# SMART QUEUE 2.0 — PRODUCTION GO-LIVE CHECKLIST

Before launching Smart Queue 2.0 into live production, complete every verification item in this checklist:

---

## 1. Database & Infrastructure Readiness

- [ ] **Supabase Migrations Applied:** All 4 migration scripts (`20261130000001` through `20261130000004`) executed without syntax warnings in Supabase SQL editor.
- [ ] **Row Level Security (RLS) Active:** Verified that RLS is toggled `ENABLE` on all 26 public tables.
- [ ] **Database Connection Pooling:** Enabled Supabase Supavisor Connection Pooling (Transaction Mode, Port 6543) for serverless environments.
- [ ] **Realtime Replication:** Verified `queue_tickets`, `counters`, `appointments`, and `counter_allocation_recommendations` are enabled in `supabase_realtime` publication.
- [ ] **Automated Backups:** Configured daily Point-in-Time Recovery (PITR) in Supabase.

---

## 2. Authentication & Tenant Security

- [ ] **Custom SMTP Provider:** Integrated production email delivery (AWS SES, SendGrid, or Resend) in Supabase Auth to guarantee deliverability of verification and reset emails.
- [ ] **Redirect URLs:** Whitelisted production domain and staging URLs in Supabase Auth URL Configuration.
- [ ] **Service-Role Key Isolation:** Audited frontend build bundle (`frontend/dist/assets/*.js`) to confirm `SUPABASE_SERVICE_ROLE_KEY` does not exist in any client-side chunk.
- [ ] **Strong Password Policy:** Enforced minimum 8 characters with lowercase, uppercase, and special characters via Zod schema.

---

## 3. External Integrations (WhatsApp & Twilio IVR)

- [ ] **WhatsApp Business Account Verification:** Verified Meta Business Manager account and official phone number display name.
- [ ] **WhatsApp Template Approval:** Submitted the 6 standard templates (`booking_confirmation`, `token_generated`, `queue_position_update`, `your_turn_alert`, `appointment_reminder`, `service_completed`) for Meta review.
- [ ] **WhatsApp Webhook Configuration:** Configured Meta callback URL (`https://<domain>/api/v1/integrations/whatsapp/webhook`) and set `WHATSAPP_APP_SECRET`.
- [ ] **Twilio Voice Webhook:** Pointed Twilio phone number voice URL to `https://<domain>/api/v1/integrations/ivr/voice` (HTTP POST).
- [ ] **Twilio Auth Token:** Configured `TWILIO_AUTH_TOKEN` in Vercel to enforce `X-Twilio-Signature` validation.

---

## 4. Performance & Scalability

- [ ] **Rate Limiting Configured:** Express rate limiter active on API routes (200 req / 15 min baseline).
- [ ] **Frontend Compression:** Verified Gzip/Brotli compression active on Vercel Edge CDN.
- [ ] **Vercel Serverless Function Limits:** Verified API handlers complete in $< 2000$ms (well below the 10s default execution timeout).
- [ ] **Database Indexes Verified:** Verified indexes on `(branch_id, status)`, `(customer_id)`, `(ticket_id)`, and `(appointment_date, start_time)`.

---

## 5. Privacy & Regulatory Compliance

- [ ] **Public Display Sanitization:** Verified that digital signage screens at `/display/:branchId` only show tokens and counter names, with zero customer names or contact info.
- [ ] **Customer Opt-In:** Verified that WhatsApp notifications check `customer_preferences.whatsapp_notifications` before sending.
- [ ] **Audit Logs:** Verified all staff counter actions (calling, serving, completing, transferring, and priority adjustments) generate audit records in `queue_events` and `audit_logs`.
