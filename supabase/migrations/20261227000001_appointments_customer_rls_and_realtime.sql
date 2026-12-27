-- ==============================================================================
-- SMART QUEUE 2.0 - CUSTOMER APPOINTMENTS RLS & REALTIME PUBLICATION
-- ==============================================================================
-- Ensures authenticated customers can view their own appointments and receive
-- Supabase Realtime updates when appointments are created or updated.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'appointments'
      AND policyname = 'Customers view own appointments'
  ) THEN
    CREATE POLICY "Customers view own appointments"
      ON public.appointments FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.customers c
          WHERE c.id = public.appointments.customer_id
            AND c.user_id = auth.uid()
        )
      );
  END IF;

  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'appointments'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;
    END IF;
  END IF;
END $$;
