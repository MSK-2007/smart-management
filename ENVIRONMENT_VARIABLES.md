# SMART QUEUE 2.0 — ENVIRONMENT VARIABLES SPECIFICATION

This document outlines all environment variables utilized in Smart Queue 2.0 across the React frontend and Node.js backend.

> [!CAUTION]
> **Secret Hygiene:** Never commit `.env` files containing real production secrets or push them to public Git repositories. Store secrets securely in the Vercel Environment Variables dashboard and Supabase Vault.

---

## 1. Backend Environment Variables (`backend/.env`)

| Variable Name | Purpose / Description | Required / Optional | Scope | Where to Obtain | Is Secret? |
|---|---|---|---|---|---|
| `PORT` | Local HTTP server listener port (e.g. `5000`). | Optional (Default: `5000`) | Backend | Local host config | No |
| `NODE_ENV` | Runtime environment (`development`, `test`, `production`). | Required | Backend | System environment | No |
| `SUPABASE_URL` | Base URL of your Supabase project instance. | Required | Backend | Supabase Dashboard -> Project Settings -> API | No |
| `SUPABASE_ANON_KEY` | Public anonymous client API key. | Required | Backend | Supabase Dashboard -> Project Settings -> API | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged admin key for bypassing RLS on server-side tasks. | **Required** | **Backend ONLY** | Supabase Dashboard -> Project Settings -> API | **YES (CRITICAL)** |
| `CORS_ORIGIN` | Whitelisted comma-separated CORS origins (e.g. `https://my-app.vercel.app`). | Required | Backend | Vercel domain setting | No |
| `API_PREFIX` | Base path prefix for REST routes (default: `/api/v1`). | Optional (Default: `/api/v1`) | Backend | Application architecture | No |
| `RATE_LIMIT_MAX` | Maximum allowed API requests per IP per rate window. | Optional (Default: `200`) | Backend | Security operations | No |
| `RATE_LIMIT_WINDOW_MS` | Rate limiting rolling window in milliseconds. | Optional (Default: `900000` / 15m)| Backend | Security operations | No |
| `WHATSAPP_API_TOKEN` | Meta Graph API bearer access token for Cloud API. | Optional (Sandbox fallback) | Backend | Meta Developer Portal -> WhatsApp -> API Setup | **YES** |
| `WHATSAPP_PHONE_NUMBER_ID` | Business WhatsApp phone number identifier. | Optional (Sandbox fallback) | Backend | Meta Developer Portal -> WhatsApp -> API Setup | No |
| `WHATSAPP_BUSINESS_ACCOUNT_ID` | Meta Business Account identifier. | Optional | Backend | Meta Business Manager | No |
| `WHATSAPP_APP_SECRET` | Meta App Secret for validating incoming webhook signatures. | Optional (Sandbox fallback) | Backend | Meta Developer Portal -> App Settings -> Basic | **YES** |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN`| Custom token for verifying incoming Meta webhooks. | Optional (Default: preset) | Backend | Configured by administrator | **YES** |
| `TWILIO_ACCOUNT_SID` | Twilio Account SID for telephony and IVR. | Optional (Sandbox fallback) | Backend | Twilio Console -> Account Info | No |
| `TWILIO_AUTH_TOKEN` | Twilio Auth Token for signing and verifying TwiML calls. | Optional (Sandbox fallback) | Backend | Twilio Console -> Account Info | **YES** |
| `TWILIO_PHONE_NUMBER` | E.164 phone number allocated to the branch IVR hotline. | Optional (Sandbox fallback) | Backend | Twilio Console -> Phone Numbers | No |

---

## 2. Frontend Environment Variables (`frontend/.env`)

> [!IMPORTANT]
> Vite only exposes environment variables prefixed with `VITE_` to client-side code. **Never** prefix `SUPABASE_SERVICE_ROLE_KEY` with `VITE_`.

| Variable Name | Purpose / Description | Required / Optional | Scope | Where to Obtain | Is Secret? |
|---|---|---|---|---|---|
| `VITE_SUPABASE_URL` | Public URL of Supabase project instance for client Auth. | Required | Frontend | Supabase Dashboard -> API | No |
| `VITE_SUPABASE_ANON_KEY` | Public anonymous API key for client-side Auth & Realtime. | Required | Frontend | Supabase Dashboard -> API | No |
| `VITE_API_URL` | Base URL of the backend REST API (e.g. `/api/v1` or full URL). | Required | Frontend | Vercel domain or `/api/v1` | No |

---

## 3. Sample Configuration Files

### `backend/.env.example`
```ini
NODE_ENV=development
PORT=5000
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJhbGciOi...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
CORS_ORIGIN=http://localhost:5173
API_PREFIX=/api/v1
RATE_LIMIT_MAX=200
RATE_LIMIT_WINDOW_MS=900000

# WhatsApp Cloud API (Optional - safe simulator mode when blank)
WHATSAPP_API_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_APP_SECRET=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=smart_queue_wa_verify_token

# Twilio IVR (Optional - safe simulator mode when blank)
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=
```

### `frontend/.env.example`
```ini
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
VITE_API_URL=/api/v1
```
