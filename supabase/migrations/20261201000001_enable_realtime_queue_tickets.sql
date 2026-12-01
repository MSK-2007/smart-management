-- ==============================================================================
-- SMART QUEUE 2.0 - ENABLE SUPABASE REALTIME PUBLICATION FOR QUEUE TABLES
-- ==============================================================================
-- Safely adds public.queue_tickets and public.counters to supabase_realtime
-- without altering existing RLS policies or exposing private customer data.

DO $$
BEGIN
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
