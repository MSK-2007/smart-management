# Smart Queue 2.0 — Updated Known Limitations

**Last Updated:** December 3, 2026  

---

## 1. Deployed Vercel Verification Pending Re-Deployment
- The production deployment at `https://smartqueuee.vercel.app` currently runs the prior commit (`9ece6c0`) where `/api/*` returned `500 FUNCTION_INVOCATION_FAILED`.
- The fixes in `api/package.json`, `api/tsconfig.json`, `backend/src/config/env.ts`, `backend/src/app.ts`, and `frontend/src/*` are **locally verified** and **verified against live Supabase**, and are **pending commit, push, and Vercel redeploy**.

## 2. Empty Production Database (`wiigzqevdatsaxeauyxc`)
- The remote Supabase database currently has `0` rows across `organizations`, `branches`, `departments`, `services`, `counters`, `staff`, `customers`, `profiles`, and `auth.users`.
- No sample hospitals or accounts were auto-inserted. An administrator must either register an organization via `/register` (Organization tab) or create an initial `SUPER_ADMIN` account in Supabase Auth + `profiles` to bootstrap hospitals, branches, departments, services, and counters.

## 3. External Messaging & Telephony Sandboxing
- Meta WhatsApp Cloud API and Twilio IVR run in sandbox/simulator mode until production API credentials and approved templates/phone numbers are configured.

## 4. Serverless Rate Limiting & Timeouts
- `express-rate-limit` uses an in-memory store that resets per serverless instance.
- Vercel Hobby tier enforces a 10-second function execution timeout.
