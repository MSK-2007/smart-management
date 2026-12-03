# Smart Queue 2.0 — Production Failure Audit

**Audited Deployment:** `https://smartqueuee.vercel.app`  
**GitHub Repository:** `https://github.com/MSK-2007/smart-management`  
**Supabase Project:** `wiigzqevdatsaxeauyxc`  
**Audit Date:** December 3, 2026  

---

## 1. Deployed Production Symptoms Observed

Probing the live deployment at `https://smartqueuee.vercel.app` produced:

| Endpoint | HTTP Status | Content-Type | `x-vercel-error` | Body Snippet |
| :--- | :--- | :--- | :--- | :--- |
| `GET /` | `200 OK` | `text/html; charset=utf-8` | `null` | React SPA `index.html` |
| `GET /api/v1/branches` | `500 Internal Server Error` | `text/plain; charset=utf-8` | `FUNCTION_INVOCATION_FAILED` | `"A server error has occurred\n\nFUNCTION_INVOCATION_FAILED..."` |
| `GET /api/v1/organizations` | `500 Internal Server Error` | `text/plain; charset=utf-8` | `FUNCTION_INVOCATION_FAILED` | `"A server error has occurred\n\nFUNCTION_INVOCATION_FAILED..."` |
| `GET /api/v1/auth/me` | `500 Internal Server Error` | `text/plain; charset=utf-8` | `FUNCTION_INVOCATION_FAILED` | `"A server error has occurred\n\nFUNCTION_INVOCATION_FAILED..."` |
| `GET /api/v1/system/health` | `500 Internal Server Error` | `text/plain; charset=utf-8` | `FUNCTION_INVOCATION_FAILED` | `"A server error has occurred\n\nFUNCTION_INVOCATION_FAILED..."` |

On the Customer Walk-In / Branch Selection page, this caused:
- `Unexpected token '^', "A server e"... is not valid JSON`
- Persistent `Loading branches...` state.

---

## 2. Root Causes Identified

### Root Cause 1 — Vercel Serverless Function Startup Crash (`FUNCTION_INVOCATION_FAILED`)
- **Cause:** `api/index.ts` imports `../backend/src/app.js`, while the repository root `package.json` lacks `"type": "module"` and has no root `tsconfig.json` or root `node_modules`. `@vercel/node` compiled `api/index.ts` in CommonJS/incompatible mode against ESM TypeScript modules (`backend/src/*` and `@smart-queue/shared`), crashing at function boot before Express could handle any route.
- **Secondary Env Risk:** `backend/src/config/env.ts` validated `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` without trimming empty-string `""` values, meaning blank Vercel env vars would throw at startup in `production`.

### Root Cause 2 — Unsafe JSON Parsing in `frontend/src/lib/api.ts`
- **Cause:** `apiRequest()` called `await response.json()` unconditionally before checking `response.ok` or `content-type`. When Vercel returned `500 text/plain` (`"A server error has occurred..."`), `JSON.parse` threw `SyntaxError` instead of surfacing a diagnostic HTTP error.

### Root Cause 3 — Missing Customer Catalog Routes & Hardcoded Fallback Services
- **Cause:** `WalkInBookingPage.tsx` and `AppointmentBookingPage.tsx` called `GET /api/v1/branches`, `GET /api/v1/departments?branchId=...`, and `GET /api/v1/departments/:deptId/services` — none of which were mounted in `branchRoutes.ts` or `departmentRoutes.ts`. Furthermore, both pages caught errors and fell back to hardcoded non-UUID services (`'general-service'`, `'gen-consult'`).

### Root Cause 4 — Empty Production Database & Hardcoded Demo Fallbacks
- **Live Supabase Inspection (`wiigzqevdatsaxeauyxc`):**
  - `organizations`: 0 rows
  - `branches`: 0 rows
  - `departments`: 0 rows
  - `services`: 0 rows
  - `counters`: 0 rows
  - `staff`: 0 rows
  - `customers`: 0 rows
  - `profiles`: 0 rows
  - `auth.users`: 0 rows
- **Frontend Defects:**
  - `LoginPage.tsx` always navigated to `/admin/dashboard` (even for `CUSTOMER` and `STAFF`) and included hardcoded non-existent demo credentials (`DemoPass123!`).
  - `App.tsx` mounted `/admin` on `<ProtectedRoute />` without `allowedRoles`, allowing `CUSTOMER` sessions to access admin routes.
  - `DashboardOverviewPage.tsx` displayed hardcoded fake KPIs (`2`, `4`, `3`).
  - `BranchManagementPage.tsx`, `CounterManagementPage.tsx`, `StaffManagementPage.tsx`, and `CommunicationDashboardPage.tsx` fell back to hardcoded seed UUIDs (`a0000000-...`, `b0000000-...`, `00000000-...`).
