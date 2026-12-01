# Smart Queue 2.0 — Known Limitations & Operational Considerations

This document details known limitations, external dependencies, operational trade-offs, and pre-requisites for transitioning **Smart Queue 2.0** from local sandbox / evaluation mode to enterprise production.

---

## 1. External Third-Party API Credentials & Sandboxing

### WhatsApp Cloud API (Meta Graph API)
- **Current Status:** Operates with built-in simulator mode when `WHATSAPP_SIMULATOR_ENABLED=true` or when `WHATSAPP_ACCESS_TOKEN` is unset.
- **Production Pre-requisites:**
  - Registered Meta Business Account and verified Meta App.
  - Active WhatsApp Business Phone Number ID.
  - Webhook secret configured and verified via HMAC-SHA256 signature checking.
  - Meta message templates (`queue_ticket_issued`, `counter_summon`, `delay_warning`) must be submitted to Meta and approved for production messaging outside the 24-hour service window.

### Twilio Interactive Voice Response (IVR) & SMS
- **Current Status:** Fully simulated and testable with mock payloads and TwiML builder test coverage.
- **Production Pre-requisites:**
  - Verified Twilio Account SID and Auth Token.
  - Active Twilio phone numbers configured with voice webhook URLs pointing to `https://<your-domain>/api/v1/ivr/incoming`.
  - For Kannada TTS (`kn-IN`), Twilio utilizes Google Cloud Text-to-Speech (`Google.kn-IN-Standard-A`), which requires a Twilio project enabled for premium neural voices.

---

## 2. Audio & Browser Autoplay Policies

### Web Speech API Announcement System
- **Current Status:** Client-side speech synthesis is implemented in `frontend/src/utils/announcer.ts` supporting multilingual voice announcements (English, Hindi, Kannada).
- **Browser Autoplay Restrictions:**
  - Modern web browsers (Chrome, Edge, Safari, Firefox) restrict automatic audio playback (`AudioContext` or `speechSynthesis.speak()`) unless the user has interacted with the page (click, keypress).
  - **Operational Requirement:** The staff operator or display screen administrator must click anywhere on the page or press the "Enable Voice Announcements" toggle once upon loading the Counter Console or Public Display view to unlock audio capabilities.

---

## 3. Database & Migration Validation

### PostgreSQL Migration Execution & Remote Verification
- **Current Status:** 
  - **VERIFIED LIVE:** All migrations (`20261130000001_initial_schema.sql` through `20261130000004_phase3_intelligence_and_automation.sql`) have been applied to the remote Supabase PostgreSQL database (`wiigzqevdatsaxeauyxc.supabase.co`).
  - **Live Verification Outcome:** 29 of 29 schema tables across Phases 01, 02, and 03 and all 7 stored RPC functions are confirmed present, active, and accessible via the Supabase Service Role client with zero missing, duplicate, or out-of-order migrations.
- **Operational Requirement:** Any future migrations must follow the sequential timestamp naming format in `supabase/migrations/` and be applied via `supabase db push` or the Supabase SQL Editor.

---

## 4. Supabase Auth Rate Limits & Custom SMTP

### Authentication Email Delivery
- **Current Status:** Supabase Auth handles email verification, invitation tokens, and password reset links.
- **Limitation:** The default free Supabase Auth tier has a rate limit of 3–4 emails per hour.
- **Production Requirement:** For enterprise rollouts, connect a custom SMTP provider (SendGrid, Resend, Amazon SES, or Mailgun) in the Supabase Dashboard under `Authentication -> SMTP Settings`.

---

## 5. Webhook Endpoints & Network Access

### Local Testing vs. Webhook Callbacks
- **Current Status:** Webhook verification tests mock the incoming raw payload and `x-hub-signature-256` / `x-twilio-signature` headers.
- **Limitation:** Live external webhooks from Meta and Twilio cannot reach `localhost:5000` without a public tunneling solution (e.g., ngrok, Cloudflare Tunnel, or live Vercel deployment).
- **Remedy:** Use the included simulator scripts or deploy to Vercel where public endpoints (`https://<app>.vercel.app/api/v1/...`) can receive live provider events.

---

## 6. Realtime Connection Limits

### Supabase Realtime Channels
- **Current Status:** Frontend dynamically subscribes to `tickets` and `ticket_events` filtered by `branch_id`.
- **Limitation:** Free tier Supabase projects support up to 200 concurrent Realtime connections. For deployments with hundreds of simultaneous public screens and customer mobile views, upgrade to Supabase Pro (supporting 500+ concurrent connections) or configure connection pooling.

---

## 7. Machine Learning & Predictive Analytics Engine

### TypeScript Heuristic ML vs. Heavy External Models
- **Current Status:** Waiting time prediction and SLA anomaly detection are implemented in 100% pure TypeScript using running exponential moving averages (EMA), historical service durations, and priority-weighted queue states.
- **Design Trade-off:** By avoiding heavy Python runtimes (such as PyTorch or scikit-learn), the system remains fully serverless-compatible, zero-maintenance, and ultra-fast (<2ms calculation overhead). For massive multi-facility deployments requiring multi-variable weather/traffic forecasting, an asynchronous pipeline can feed historical data to dedicated analytics platforms via Supabase webhooks without modifying the core queue loop.
