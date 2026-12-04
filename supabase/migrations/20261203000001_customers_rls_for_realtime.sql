-- ==============================================================================
-- SMART QUEUE 2.0 - FIX CUSTOMERS RLS FOR REALTIME TICKET TRACKING
-- ==============================================================================
-- public.customers has RLS enabled without a SELECT policy, which caused
-- queue_tickets and appointments customer ownership RLS policies (and Supabase
-- Realtime postgres_changes) to evaluate EXISTS (SELECT 1 FROM customers ...) as false.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customers'
      AND policyname = 'Customers view own customer record'
  ) THEN
    CREATE POLICY "Customers view own customer record"
      ON public.customers FOR SELECT
      USING (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customers'
      AND policyname = 'Staff view org customers'
  ) THEN
    CREATE POLICY "Staff view org customers"
      ON public.customers FOR SELECT
      USING (public.is_org_member(organization_id));
  END IF;

  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'queue_tickets'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.queue_tickets;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'counters'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.counters;
    END IF;
  END IF;
END $$;
