# Smart Queue 2.0 — Live Remote Smoke Test Report

**Target Supabase Project:** `wiigzqevdatsaxeauyxc` (`wiigzqevdatsaxeauyxc.supabase.co`)  
**Current Verification Date:** December 1, 2026  
**Overall Status:** **13 / 13 PASS (100% Live Remote Verified)**  

---

## 1. Environment & Security Pre-Flight Validation

| Check | Status | Details / Notes |
| :--- | :--- | :--- |
| **Root `.env`** | **PASS** | `SUPABASE_URL` (`wiigzqevdatsaxeauyxc.supabase.co`), `SUPABASE_ANON_KEY` (`sb_publisha...`, 46 chars), and `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_...`, 41 chars) verified valid. |
| **`backend/.env` (Standalone)** | **PASS** | Updated placeholder `SUPABASE_URL` and `SUPABASE_ANON_KEY` to match verified project credentials while preserving the valid `sb_secret_...` key. `auth.admin.listUsers()` succeeded directly using `backend/.env`. |
| **Git Exclusion** | **PASS** | `git check-ignore -v .env backend/.env frontend/.env` confirmed all `.env` files are excluded by `.gitignore`. `git ls-files "*.env*"` tracks only `.env.example`. |
| **Secret Exposure** | **PASS** | Zero credentials, passwords, or JWT tokens printed in logs or reports. |
| **`seed.sql` Inspection** | **PASS** | Inspected `supabase/seed/seed.sql` prior to testing; isolated `SMOKETEST_*` entities were used and cleaned up afterward without touching real/demo data. |

---

## 2. Authoritative 13-Step Live Smoke Test Results (December 1, 2026)

All API requests were executed against the compiled Express backend (`backend/dist/app.js`) connected live to **`wiigzqevdatsaxeauyxc.supabase.co`**, using real Supabase Auth JWT sessions.

| # | Test Step | Status | Test Account Role | Data Changed | Cleanup Status | Observed Evidence |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | Remote Supabase connection | **PASS** | Service Role | No | N/A | Connected to `wiigzqevdatsaxeauyxc.supabase.co`; `organizations` query OK; `get_public_queue_display()` RPC returned `[]`. |
| **2** | Admin authentication & role verification | **PASS** | `ADMIN` | Yes (Auth user + Org) | Cleaned up | `signInWithPassword` + `GET /api/v1/auth/me` → HTTP `200`, `role=ADMIN`. |
| **3** | Customer authentication & RBAC check | **PASS** | `CUSTOMER` | Yes (Auth user) | Cleaned up | `GET /api/v1/auth/me` → HTTP `200` (`role=CUSTOMER`); `GET /api/v1/automation/history` → HTTP `403 Forbidden`. |
| **4** | Customer walk-in ticket creation | **PASS** | `CUSTOMER` | Yes (`queue_tickets`) | Cleaned up | `POST /api/v1/queue/tickets` → HTTP `201`, `status=WAITING`. |
| **5** | Automatic token generation | **PASS** | `CUSTOMER` | Yes (`daily_token_sequences`) | Cleaned up | Generated `ticket_number=S-001`, `daily_sequence=1`. |
| **6** | Realtime queue updates | **PASS** | `STAFF` (Anon + JWT) | Yes (temp ticket + counter) | Cleaned up & Unsubscribed | Authenticated `STAFF` channel (`realtime.setAuth`) reached `SUBSCRIBED`; received `queue_tickets` `INSERT` (`R-001`, `WAITING`), `queue_tickets` `UPDATE` (`R-001`, `CALLED`), and `counters` `UPDATE` (`C1`, `OCCUPIED`) within 15s. Zero PII exposed. |
| **7** | Staff call-next and start-service operations | **PASS** | `STAFF` | Yes (`queue_tickets`, `counters`, `queue_events`) | Cleaned up | `POST /api/v1/queue/staff/call-next` → HTTP `200` (`status=CALLED`); `POST /api/v1/queue/staff/tickets/:id/start` → HTTP `200` (`status=SERVING`, `counter=C1`). |
| **8** | Complete ticket | **PASS** | `STAFF` | Yes (`status=COMPLETED`) | Cleaned up | `POST /api/v1/queue/staff/tickets/:id/complete` → HTTP `200`, `status=COMPLETED`. |
| **9** | Customer ownership & unauthorized-access rejection | **PASS** | `CUSTOMER` (Foreign) | No | N/A | Foreign `GET /api/v1/queue/tickets/:id` → HTTP `403`; `GET /api/v1/queue/tickets/:id/events` → HTTP `403`; direct Supabase RLS query returned `0` rows. |
| **10** | Appointment booking & check-in | **PASS** | `CUSTOMER` + `STAFF` | Yes (`appointments`, `queue_tickets`) | Cleaned up | `POST /api/v1/appointments` → HTTP `201`; `POST /api/v1/appointments/:id/check-in` → HTTP `200` (`ticket=S-002`). |
| **11** | Intelligence endpoints using actual DB records | **PASS** | `ADMIN` | Yes (prediction cache) | Cleaned up | `GET /api/v1/intelligence/overview/:branchId` → HTTP `200`; `GET /api/v1/intelligence/waiting-time` → HTTP `200`. |
| **12** | Automation execution & audit-event integrity | **PASS** | `ADMIN` | Yes (`automation_jobs`, `queue_events`) | Cleaned up | `POST /api/v1/automation/sweep` → HTTP `200` (`0/0 appointments marked NO_SHOW`); `queue_events` audit trail verified: `TICKET_CREATED -> TICKET_CALLED -> SERVING_STARTED -> TICKET_COMPLETED`. |
| **13** | WhatsApp and IVR simulators only | **PASS** | `ADMIN` | No (Simulator sandbox) | N/A | `POST /api/v1/integrations/whatsapp/simulate` → HTTP `200` (Mock ID `sim_wamid_...`); `POST /api/v1/integrations/ivr/simulate` (`language=kn`) → HTTP `200` (TwiML generated). |

---

## 3. Realtime Publication Verification (`20261201000001_enable_realtime_queue_tickets.sql`)

- **Initial Root Cause:** Phase 01–03 migrations did not add `public.queue_tickets` or `public.counters` to the `supabase_realtime` publication.
- **Corrective Migration Applied:** [`supabase/migrations/20261201000001_enable_realtime_queue_tickets.sql`](file:///c:/Manish/Smart%20Queue/supabase/migrations/20261201000001_enable_realtime_queue_tickets.sql) was applied to remote project `wiigzqevdatsaxeauyxc`, adding `public.queue_tickets` and `public.counters` to `supabase_realtime` while preserving all RLS policies (`20261130000002_rls_and_policies.sql`).
- **Authenticated Integration Evidence:** Subscribed as an authenticated `STAFF` user (`staffClient.realtime.setAuth(...)`), confirmed `SUBSCRIBED`, and verified live `postgres_changes` delivery:
  - `queue_tickets` `INSERT`: `id=f4dd5447-6eea-4f95-8e19-a7e2bb93e8f2`, `ticket_number=R-001`, `status=WAITING`
  - `queue_tickets` `UPDATE`: `id=f4dd5447-6eea-4f95-8e19-a7e2bb93e8f2`, `ticket_number=R-001`, `status=CALLED`
  - `counters` `UPDATE`: `id=0c67d9c5-dc01-4144-ac4b-ba43e71e9949`, `number=C1`, `status=OCCUPIED`
  - **Privacy Check:** Event payload keys contained zero PII (`email`, `phone`, `full_name` are not stored on `queue_tickets`; only `customer_id` UUID).

---

## 4. Production Defects Caught & Fixed During Live Testing

1. **`callNextTicket` Staff FK Mismatch & Infinite Recursion ([`queueEngine.ts`](file:///c:/Manish/Smart%20Queue/backend/src/services/queueEngine.ts)):** Resolved `staff.id` from `public.staff` via `user_id` instead of passing `auth.users.id` directly into `queue_tickets.staff_id`, threw immediately on `updateError`, and added a `retryCount < 3` guard.
2. **PostgREST Ambiguous `counters` Relationship & Branch Column ([`queueEngine.ts`](file:///c:/Manish/Smart%20Queue/backend/src/services/queueEngine.ts), [`publicDisplayService.ts`](file:///c:/Manish/Smart%20Queue/backend/src/services/publicDisplayService.ts)):** Disambiguated `counters!queue_tickets_counter_id_fkey(...)` and replaced `branches(..., address, ...)` with `address_line1, city`.

---

## 5. Cleanup & Regression Verification

- **Smoke Test Cleanup:** All `SMOKETEST_*` rows across `queue_events`, `queue_tickets`, `appointments`, `daily_token_sequences`, `automation_jobs`, `waiting_time_predictions`, `queue_forecasts`, `crowd_predictions`, `counter_allocation_recommendations`, `audit_logs`, `staff_assignments`, `staff`, `customers`, `counter_services`, `counters`, `services`, `service_categories`, `departments`, `branch_settings`, `branches`, `organization_members`, `organizations`, `profiles`, and all temporary Auth users were deleted.
- **Monorepo Regression Tests (`npm test`):** **59 / 59 Passed** (10 shared + 49 backend).

---

## 6. Historical Attempts

- **November 30, 2026 (Initial Attempt):** Halted at Step 2 (`STOPPED AT STEP 2`) because `SUPABASE_SERVICE_ROLE_KEY` in `.env` was initially a publishable key (`sb_publishab...`). Resolved on December 1, 2026 after environment configuration was updated.
