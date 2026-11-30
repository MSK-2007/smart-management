-- ==============================================================================
-- SMART QUEUE 2.0 - PHASE 02: QUEUE ENGINE & APPOINTMENTS (MIGRATION 003)
-- ==============================================================================

-- ==============================================================================
-- 1. APPOINTMENTS TABLE
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
    appointment_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    slot_number INT NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW', 'COMPLETED')),
    ticket_id UUID REFERENCES public.queue_tickets(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_appointments_org ON public.appointments(organization_id);
CREATE INDEX IF NOT EXISTS idx_appointments_branch ON public.appointments(branch_id);
CREATE INDEX IF NOT EXISTS idx_appointments_customer ON public.appointments(customer_id);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON public.appointments(appointment_date, start_time);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON public.appointments(status);

-- Database-level slot protection: Prevents double booking the same slot capacity
CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_slot_unique 
ON public.appointments(branch_id, service_id, appointment_date, start_time, slot_number) 
WHERE status IN ('CONFIRMED', 'CHECKED_IN');

-- ==============================================================================
-- 2. DAILY TOKEN SEQUENCES (CONCURRENCY-SAFE ATOMIC COUNTERS)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.daily_token_sequences (
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
    sequence_date DATE NOT NULL DEFAULT CURRENT_DATE,
    current_sequence INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    PRIMARY KEY (branch_id, service_id, sequence_date)
);

-- ==============================================================================
-- 3. IMMUTABLE DATE FUNCTION & UNIQUE CONSTRAINT ON QUEUE TICKETS
-- ==============================================================================
-- In PostgreSQL, casting TIMESTAMPTZ to DATE without explicit timezone is STABLE,
-- not IMMUTABLE. This helper function guarantees an immutable UTC date for indexing.
CREATE OR REPLACE FUNCTION public.immutable_utc_date(ts TIMESTAMPTZ)
RETURNS DATE
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT (ts AT TIME ZONE 'UTC')::date;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_queue_tickets_daily_unique
ON public.queue_tickets(branch_id, (public.immutable_utc_date(issued_at)), ticket_number);

-- ==============================================================================
-- 4. ATOMIC FUNCTION: GENERATE NEXT QUEUE TOKEN
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.generate_next_queue_token(
    p_org_id UUID,
    p_branch_id UUID,
    p_dept_id UUID,
    p_service_id UUID,
    p_cust_id UUID,
    p_priority public.priority_level DEFAULT 'REGULAR',
    p_score INT DEFAULT 10,
    p_is_appointment BOOLEAN DEFAULT false,
    p_notes TEXT DEFAULT NULL
)
RETURNS public.queue_tickets
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_prefix TEXT;
    v_est_duration INT;
    v_seq INT;
    v_ticket_num TEXT;
    v_waiting_count INT;
    v_est_wait INT;
    v_ticket public.queue_tickets;
BEGIN
    -- Fetch service details (prefix and estimated duration)
    SELECT prefix, estimated_duration_minutes 
    INTO v_prefix, v_est_duration
    FROM public.services 
    WHERE id = p_service_id;

    IF v_prefix IS NULL THEN
        v_prefix := 'Q';
    END IF;

    IF v_est_duration IS NULL THEN
        v_est_duration := 15;
    END IF;

    -- Concurrency-safe atomic increment of daily sequence
    INSERT INTO public.daily_token_sequences (branch_id, service_id, sequence_date, current_sequence)
    VALUES (p_branch_id, p_service_id, CURRENT_DATE, 1)
    ON CONFLICT (branch_id, service_id, sequence_date)
    DO UPDATE SET 
        current_sequence = public.daily_token_sequences.current_sequence + 1,
        updated_at = timezone('utc', now())
    RETURNING current_sequence INTO v_seq;

    -- Format token number: e.g. "A-101"
    v_ticket_num := v_prefix || '-' || LPAD(v_seq::text, 3, '0');

    -- Calculate estimated wait minutes based on waiting tickets ahead
    SELECT COUNT(*) INTO v_waiting_count
    FROM public.queue_tickets
    WHERE branch_id = p_branch_id 
      AND service_id = p_service_id
      AND status = 'WAITING';

    v_est_wait := GREATEST(5, (v_waiting_count * v_est_duration));

    -- Insert new ticket
    INSERT INTO public.queue_tickets (
        organization_id,
        branch_id,
        department_id,
        service_id,
        customer_id,
        ticket_number,
        daily_sequence,
        priority_level,
        priority_score,
        status,
        issued_at,
        estimated_wait_minutes,
        notes,
        is_appointment
    ) VALUES (
        p_org_id,
        p_branch_id,
        p_dept_id,
        p_service_id,
        p_cust_id,
        v_ticket_num,
        v_seq,
        p_priority,
        p_score,
        'WAITING',
        timezone('utc', now()),
        v_est_wait,
        p_notes,
        p_is_appointment
    )
    RETURNING * INTO v_ticket;

    -- Record initial queue event
    INSERT INTO public.queue_events (
        ticket_id,
        actor_id,
        event_type,
        previous_status,
        new_status,
        metadata
    ) VALUES (
        v_ticket.id,
        NULL,
        'TICKET_CREATED',
        NULL,
        'WAITING',
        jsonb_build_object(
            'ticket_number', v_ticket_num,
            'is_appointment', p_is_appointment,
            'priority_level', p_priority
        )
    );

    RETURN v_ticket;
END;
$$;

-- ==============================================================================
-- 5. ATOMIC FUNCTION: CALL NEXT TICKET (CONCURRENCY SAFE WITH SKIP LOCKED)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.call_next_queue_ticket(
    p_counter_id UUID,
    p_staff_id UUID,
    p_actor_id UUID DEFAULT NULL
)
RETURNS public.queue_tickets
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_counter public.counters;
    v_ticket_id UUID;
    v_ticket public.queue_tickets;
    v_service_ids UUID[];
BEGIN
    -- 1. Verify counter existence
    SELECT * INTO v_counter FROM public.counters WHERE id = p_counter_id;
    IF v_counter IS NULL THEN
        RAISE EXCEPTION 'Counter not found';
    END IF;

    -- Prevent orphaning: Counter cannot call next if already occupied with active ticket
    IF v_counter.current_ticket_id IS NOT NULL THEN
        PERFORM 1 FROM public.queue_tickets 
        WHERE id = v_counter.current_ticket_id 
          AND status IN ('CALLED', 'SERVING');
        IF FOUND THEN
            RAISE EXCEPTION 'Counter is already serving an active ticket. Please complete or hold it before calling next.';
        END IF;
    END IF;

    -- 2. Fetch service IDs served by this counter
    SELECT ARRAY_AGG(service_id) INTO v_service_ids
    FROM public.counter_services
    WHERE counter_id = p_counter_id;

    -- 3. Lock and fetch next waiting ticket (SKIP LOCKED avoids race conditions)
    SELECT id INTO v_ticket_id
    FROM public.queue_tickets
    WHERE branch_id = v_counter.branch_id
      AND status = 'WAITING'
      AND (v_service_ids IS NULL OR service_id = ANY(v_service_ids))
    ORDER BY priority_score DESC, issued_at ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF v_ticket_id IS NULL THEN
        RETURN NULL;
    END IF;

    -- 4. Transition ticket to CALLED
    UPDATE public.queue_tickets
    SET status = 'CALLED',
        counter_id = p_counter_id,
        staff_id = p_staff_id,
        called_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    WHERE id = v_ticket_id
    RETURNING * INTO v_ticket;

    -- 5. Update counter status
    UPDATE public.counters
    SET current_ticket_id = v_ticket_id,
        status = 'OCCUPIED',
        updated_at = timezone('utc', now())
    WHERE id = p_counter_id;

    -- 6. Record queue event
    INSERT INTO public.queue_events (
        ticket_id,
        actor_id,
        event_type,
        previous_status,
        new_status,
        counter_id,
        metadata
    ) VALUES (
        v_ticket_id,
        p_actor_id,
        'TICKET_CALLED',
        'WAITING',
        'CALLED',
        p_counter_id,
        jsonb_build_object(
            'counter_id', p_counter_id,
            'staff_id', p_staff_id,
            'counter_number', v_counter.number
        )
    );

    RETURN v_ticket;
END;
$$;

-- ==============================================================================
-- 6. PUBLIC DIGITAL QUEUE DISPLAY (NON-PII FUNCTION)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_public_queue_display(p_branch_id UUID)
RETURNS TABLE (
    ticket_number TEXT,
    counter_name TEXT,
    counter_number TEXT,
    service_name TEXT,
    status public.queue_ticket_status,
    called_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
AS $$
    SELECT 
        qt.ticket_number,
        c.name AS counter_name,
        c.number AS counter_number,
        s.name AS service_name,
        qt.status,
        qt.called_at
    FROM public.queue_tickets qt
    JOIN public.counters c ON qt.counter_id = c.id
    JOIN public.services s ON qt.service_id = s.id
    WHERE qt.branch_id = p_branch_id
      AND qt.status IN ('CALLED', 'SERVING')
    ORDER BY qt.called_at DESC
    LIMIT 10;
$$;

-- ==============================================================================
-- 7. ROW LEVEL SECURITY (APPOINTMENTS & SEQUENCES)
-- ==============================================================================
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_token_sequences ENABLE ROW LEVEL SECURITY;

-- Appointments RLS: Organization members can manage
CREATE POLICY appointments_org_member_all ON public.appointments
    FOR ALL
    TO authenticated
    USING (public.is_org_member(organization_id))
    WITH CHECK (public.is_org_member(organization_id));

-- Appointments RLS: Super admin override
CREATE POLICY appointments_super_admin_all ON public.appointments
    FOR ALL
    TO authenticated
    USING (public.is_super_admin())
    WITH CHECK (public.is_super_admin());

-- Daily token sequences RLS: Staff & Org members
CREATE POLICY sequences_org_member_all ON public.daily_token_sequences
    FOR ALL
    TO authenticated
    USING (true)
    WITH CHECK (true);
