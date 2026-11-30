-- ==============================================================================
-- SMART QUEUE 2.0 - PHASE 03: INTELLIGENCE, ADVANCED ANALYTICS & AUTOMATION
-- ==============================================================================

-- 1. WAITING TIME PREDICTIONS
CREATE TABLE IF NOT EXISTS public.waiting_time_predictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
    ticket_id UUID REFERENCES public.queue_tickets(id) ON DELETE CASCADE,
    predicted_wait_minutes INT NOT NULL,
    confidence_score NUMERIC(3,2) NOT NULL,
    model_version TEXT NOT NULL DEFAULT 'v1.0-statistical',
    factors JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_waiting_preds_branch ON public.waiting_time_predictions(branch_id);
CREATE INDEX IF NOT EXISTS idx_waiting_preds_ticket ON public.waiting_time_predictions(ticket_id);
CREATE INDEX IF NOT EXISTS idx_waiting_preds_created ON public.waiting_time_predictions(created_at);

-- 2. QUEUE FORECASTS
CREATE TABLE IF NOT EXISTS public.queue_forecasts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
    forecast_window TEXT NOT NULL, -- '30M', '1H', '2H', 'DAY'
    target_time TIMESTAMPTZ NOT NULL,
    predicted_arrivals INT NOT NULL,
    lower_bound INT NOT NULL,
    upper_bound INT NOT NULL,
    model_version TEXT NOT NULL DEFAULT 'v1.0-timeseries',
    actual_arrivals INT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_forecasts_branch ON public.queue_forecasts(branch_id, target_time);

-- 3. COUNTER ALLOCATION RECOMMENDATIONS
CREATE TABLE IF NOT EXISTS public.counter_allocation_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    counter_id UUID REFERENCES public.counters(id) ON DELETE SET NULL,
    department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    recommended_action TEXT NOT NULL, -- 'OPEN_COUNTER', 'CLOSE_COUNTER', 'REASSIGN_STAFF', 'RECONFIGURE_SERVICES'
    reason TEXT NOT NULL,
    expected_impact JSONB NOT NULL DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DISMISSED')),
    approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_counter_recs_branch ON public.counter_allocation_recommendations(branch_id, status);

-- 4. CROWD PREDICTIONS
CREATE TABLE IF NOT EXISTS public.crowd_predictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    current_level TEXT NOT NULL CHECK (current_level IN ('LOW', 'MODERATE', 'HIGH', 'VERY_HIGH')),
    predicted_level_30m TEXT NOT NULL CHECK (predicted_level_30m IN ('LOW', 'MODERATE', 'HIGH', 'VERY_HIGH')),
    predicted_level_1h TEXT NOT NULL CHECK (predicted_level_1h IN ('LOW', 'MODERATE', 'HIGH', 'VERY_HIGH')),
    predicted_level_2h TEXT NOT NULL CHECK (predicted_level_2h IN ('LOW', 'MODERATE', 'HIGH', 'VERY_HIGH')),
    peak_time TIMESTAMPTZ,
    active_waiting_count INT NOT NULL,
    estimated_capacity INT NOT NULL,
    utilization_rate NUMERIC(5,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_crowd_preds_branch ON public.crowd_predictions(branch_id, created_at DESC);

-- 5. NO-SHOW RISK ADVISORY PREDICTIONS
CREATE TABLE IF NOT EXISTS public.no_show_risk_predictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES public.customers(id) ON DELETE CASCADE,
    appointment_id UUID REFERENCES public.appointments(id) ON DELETE CASCADE,
    risk_score NUMERIC(3,2) NOT NULL,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH')),
    contributing_factors JSONB NOT NULL DEFAULT '{}'::jsonb,
    confidence TEXT NOT NULL CHECK (confidence IN ('LOW', 'MEDIUM', 'HIGH')),
    model_version TEXT NOT NULL DEFAULT 'v1.0-risk-heuristic',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_no_show_preds_appt ON public.no_show_risk_predictions(appointment_id);

-- 6. AUTOMATION JOBS & EXECUTION AUDIT
CREATE TABLE IF NOT EXISTS public.automation_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    job_type TEXT NOT NULL, -- 'NO_SHOW_SWEEP', 'QUEUE_TIMEOUT_SWEEP', 'APPOINTMENT_REMINDER_SWEEP'
    status TEXT NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'FAILED', 'RUNNING')),
    items_processed INT NOT NULL DEFAULT 0,
    items_affected INT NOT NULL DEFAULT 0,
    execution_duration_ms INT NOT NULL DEFAULT 0,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_automation_jobs_branch ON public.automation_jobs(branch_id, created_at DESC);

-- 7. INTEGRATION SETTINGS (WHATSAPP & TWILIO IVR CONFIGURATION)
CREATE TABLE IF NOT EXISTS public.integration_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    channel TEXT NOT NULL CHECK (channel IN ('WHATSAPP', 'TWILIO_IVR')),
    is_enabled BOOLEAN NOT NULL DEFAULT false,
    is_sandbox BOOLEAN NOT NULL DEFAULT true,
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE(organization_id, channel)
);

CREATE INDEX IF NOT EXISTS idx_integration_settings_org ON public.integration_settings(organization_id);

-- ==============================================================================
-- 8. ROW LEVEL SECURITY (PHASE 03 TABLES)
-- ==============================================================================
ALTER TABLE public.waiting_time_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queue_forecasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counter_allocation_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crowd_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.no_show_risk_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;

-- Organization members policy for all new tables
CREATE POLICY waiting_preds_org_all ON public.waiting_time_predictions
    FOR ALL TO authenticated
    USING (public.is_org_member(organization_id))
    WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY forecasts_org_all ON public.queue_forecasts
    FOR ALL TO authenticated
    USING (public.is_org_member(organization_id))
    WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY counter_recs_org_all ON public.counter_allocation_recommendations
    FOR ALL TO authenticated
    USING (public.is_org_member(organization_id))
    WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY crowd_preds_org_all ON public.crowd_predictions
    FOR ALL TO authenticated
    USING (public.is_org_member(organization_id))
    WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY no_show_preds_org_all ON public.no_show_risk_predictions
    FOR ALL TO authenticated
    USING (public.is_org_member(organization_id))
    WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY auto_jobs_org_all ON public.automation_jobs
    FOR ALL TO authenticated
    USING (public.is_org_member(organization_id))
    WITH CHECK (public.is_org_member(organization_id));

CREATE POLICY integ_settings_org_all ON public.integration_settings
    FOR ALL TO authenticated
    USING (public.is_org_admin(organization_id))
    WITH CHECK (public.is_org_admin(organization_id));
