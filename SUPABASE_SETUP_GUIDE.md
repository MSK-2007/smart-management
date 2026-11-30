# SMART QUEUE 2.0 — SUPABASE SETUP & MIGRATIONS GUIDE

## 1. Overview

Smart Queue 2.0 utilizes Supabase as its primary database, authentication provider, and real-time event bus. The database schema encompasses 26 tables, granular Row-Level Security (RLS) policies, transactional token generation, and audit logging across Phases 01–04.

---

## 2. Setting Up a Supabase Project

1. Log in to the [Supabase Dashboard](https://supabase.com/dashboard) and click **New Project**.
2. Set your **Project Name** (e.g., `smart-queue-prod`).
3. Generate and store a secure **Database Password**.
4. Choose an AWS region closest to your operational branches (e.g., `ap-south-1` Mumbai for India).
5. Click **Create new project**.

---

## 3. Applying Database Migrations

Apply the migration scripts sequentially via the **Supabase SQL Editor** or via the **Supabase CLI**:

### Order of Migration Execution:

1. **Phase 01: Core Entities & Enums**
   - File: `supabase/migrations/20261130000001_initial_schema.sql`
   - Defines: `profiles`, `organizations`, `branches`, `departments`, `counters`, `staff`, `services`, `customers`, `queue_tickets`, `queue_events`, `notifications`, `audit_logs`.

2. **Phase 01: RLS Policies & Security Functions**
   - File: `supabase/migrations/20261130000002_rls_and_policies.sql`
   - Defines: RLS helper functions (`is_org_member`, `is_org_admin`, `is_branch_staff`) and tenant boundary enforcement policies.

3. **Phase 02: Queue Engine & Appointments**
   - File: `supabase/migrations/20261130000003_phase2_queue_and_appointments.sql`
   - Defines: `appointments` table, immutable UTC date token uniqueness constraint (`idx_queue_tickets_daily_unique`), appointment capacity index (`idx_appointments_slot_unique`), and real-time replication triggers.

4. **Phase 03: Intelligence & Automation**
   - File: `supabase/migrations/20261130000004_phase3_intelligence_and_automation.sql`
   - Defines: `waiting_time_predictions`, `queue_forecasts`, `counter_allocation_recommendations`, `crowd_predictions`, `no_show_risk_predictions`, `automation_jobs`, `integration_settings`.

5. **Initial Demonstration Seed Data (Optional for testing):**
   - File: `supabase/seed/seed.sql`
   - Seeds: Test organization, Indiranagar Central Branch, sample counters, services, and default administrative profiles.

---

## 4. Enabling Supabase Realtime Replication

To enable live queue desk updates and instant TV display refreshes:
1. In the Supabase Dashboard, navigate to **Database -> Publications**.
2. Select the `supabase_realtime` publication.
3. Ensure the following tables are toggled **ON**:
   - `queue_tickets`
   - `counters`
   - `counter_allocation_recommendations`
   - `appointments`

---

## 5. Configuring Supabase Auth

1. Under **Authentication -> Providers -> Email**:
   - Toggle **Enable Email provider** ON.
   - For production, configure an SMTP service (SendGrid, AWS SES, or Resend) for verification and password reset emails.
2. Under **Authentication -> URL Configuration**:
   - Set **Site URL** to your Vercel deployment (e.g. `https://smart-queue-prod.vercel.app`).
   - Add redirect URLs: `https://smart-queue-prod.vercel.app/**`, `http://localhost:5173/**`.
