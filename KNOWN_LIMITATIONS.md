# Smart Queue 2.0 — Known Limitations & Operational Considerations

**Last Updated:** December 3, 2026

---

## 1. External Third-Party API Credentials & Sandboxing

- **WhatsApp Cloud API (Meta Graph API):** Runs in built-in simulator mode when `WHATSAPP_API_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` are unset. Production requires a verified Meta Business Account, approved templates, and webhook HMAC-SHA256 verification.
- **Twilio IVR & SMS:** Runs in simulator mode until `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER` are configured. Kannada TTS (`kn-IN`) uses Twilio's `Google.kn-IN-Standard-A` voice.

## 2. Production Database Initial State (`wiigzqevdatsaxeauyxc`)

- All Phase 01–04 migrations (including `20261201000001_enable_realtime_queue_tickets.sql`) have been applied to remote Supabase.
- The production database currently has `0` rows across `organizations`, `branches`, `departments`, `services`, `counters`, `staff`, `customers`, `profiles`, and `auth.users`.
- No sample hospitals or demo credentials are auto-inserted. An administrator must register an organization via `/register` (Organization tab) or create a `SUPER_ADMIN` user in Supabase Auth + `public.profiles`.

## 3. Vercel Deployment & Serverless Constraints

- **Redeploy Required:** Production fixes committed at `2d34421` (`api/package.json`, `api/tsconfig.json`, backend catalog routes, CORS, and frontend UI/UX overhaul) must be deployed by Vercel before `https://smartqueuee.vercel.app` reflects them.
- **In-Memory Rate Limiting:** `express-rate-limit` uses an in-memory store that resets per serverless instance.
- **Execution Limits:** Vercel Hobby plans enforce a 10-second serverless function timeout.

## 4. Browser Audio Autoplay & Supabase Auth Tier Limits

- **Web Speech API:** Browsers require a user click/interaction before `speechSynthesis.speak()` can play voice announcements on Counter Console or Public Display pages.
- **Supabase Auth Free Tier:** Default email rate limit is 3–4 emails/hour; configure custom SMTP in Supabase Dashboard for production scale.
- **Supabase Realtime:** Free tier supports up to 200 concurrent WebSocket connections.
