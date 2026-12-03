# Smart Queue 2.0 — Production Fix Report

**Date:** December 3, 2026  
**Scope:** Phases 1–5 Functional Remediation + Phase 7 Regression Verification  

---

## 1. Fixes Implemented

### 1.1 Vercel Serverless ESM & Environment Hardening
- **Root Cause:** `api/index.ts` lacked ESM package/tsconfig configuration, causing `@vercel/node` to fail with `FUNCTION_INVOCATION_FAILED`. Empty string env vars or preview-domain CORS origins could also fail in production.
- **Files Changed:**
  - [`api/package.json`](file:///c:/Manish/Smart%20Queue/api/package.json) *(created `{ "type": "module" }`)*
  - [`api/tsconfig.json`](file:///c:/Manish/Smart%20Queue/api/tsconfig.json) *(created, extends `../tsconfig.base.json`)*
  - [`backend/src/config/env.ts`](file:///c:/Manish/Smart%20Queue/backend/src/config/env.ts) *(sanitizes empty-string env vars via `z.preprocess`)*
  - [`backend/src/app.ts`](file:///c:/Manish/Smart%20Queue/backend/src/app.ts) *(allows same-origin `https://${req.headers.host}` in CORS alongside `CORS_ORIGIN`)*
- **Verification:** Locally verified (`npm run build`, `/api/v1/system/health` HTTP `200` with live Supabase). **Not yet verified on deployed Vercel** (awaiting push & deploy approval).

### 1.2 Safe API Response Handling
- **Root Cause:** `apiRequest()` in `frontend/src/lib/api.ts` called `response.json()` unconditionally.
- **Files Changed:** [`frontend/src/lib/api.ts`](file:///c:/Manish/Smart%20Queue/frontend/src/lib/api.ts)
- **Fix:** Reads `response.text()`, checks JSON parsing inside `try/catch`, and throws an explicit diagnostic error (`Server returned non-JSON response (HTTP <status>, <content-type>): <snippet>`) when HTML/plaintext is received.
- **Verification:** Locally verified via TypeScript & Vite build (`npm run build`).

### 1.3 Customer Catalog Routes & Booking Flow Fixes
- **Root Cause:** Customer booking pages called unmounted routes (`/branches`, `/departments?branchId=...`, `/departments/:deptId/services`) and fell back to fake hardcoded services.
- **Files Changed:**
  - [`backend/src/services/branchService.ts`](file:///c:/Manish/Smart%20Queue/backend/src/services/branchService.ts) (`listPublicBranches`)
  - [`backend/src/controllers/branchController.ts`](file:///c:/Manish/Smart%20Queue/backend/src/controllers/branchController.ts) (`listPublic`)
  - [`backend/src/routes/branchRoutes.ts`](file:///c:/Manish/Smart%20Queue/backend/src/routes/branchRoutes.ts) (`GET /api/v1/branches`)
  - [`backend/src/controllers/organizationController.ts`](file:///c:/Manish/Smart%20Queue/backend/src/controllers/organizationController.ts) (allows `CUSTOMER` to list active organizations)
  - [`backend/src/routes/departmentRoutes.ts`](file:///c:/Manish/Smart%20Queue/backend/src/routes/departmentRoutes.ts) (`GET /api/v1/departments` & `GET /api/v1/departments/:departmentId/services`)
  - [`frontend/src/pages/customer/WalkInBookingPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/customer/WalkInBookingPage.tsx) & [`frontend/src/pages/customer/AppointmentBookingPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/customer/AppointmentBookingPage.tsx)
- **Verification:** Verified against live Supabase (`GET /api/v1/branches` returned `200 {"success":true,"data":[]}`); full monorepo build & 59/59 unit tests passed.

### 1.4 Authentication, Role Routing & RBAC Enforcement
- **Root Cause:** `LoginPage` redirected all users to `/admin/dashboard`; `/admin` routes lacked `allowedRoles`; `authService.register` accepted arbitrary `role`; `AuthContext` did not normalize `organization_id`/`branch_id`.
- **Files Changed:**
  - [`backend/src/services/authService.ts`](file:///c:/Manish/Smart%20Queue/backend/src/services/authService.ts) (locks public registration to `CUSTOMER`, or `ADMIN` only when creating an organization)
  - [`frontend/src/context/AuthContext.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/context/AuthContext.tsx) (normalizes `organizationId`/`branchId` and returns `AuthUser` from `login`/`register`)
  - [`frontend/src/App.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/App.tsx) (enforces `ALL_STAFF_ROLES`, `MANAGER_ROLES`, and `ADMIN_ROLES` via `ProtectedRoute`)
  - [`frontend/src/pages/auth/LoginPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/auth/LoginPage.tsx) & [`frontend/src/pages/auth/RegisterPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/auth/RegisterPage.tsx)
- **Verification:** Locally compiled & unit-tested; role-based redirects and route guards verified in code.

### 1.5 Real Database Scope & Removal of Hardcoded Fallbacks
- **Files Changed:**
  - [`frontend/src/hooks/useOrgBranchScope.ts`](file:///c:/Manish/Smart%20Queue/frontend/src/hooks/useOrgBranchScope.ts) *(created)*
  - [`frontend/src/pages/dashboard/DashboardOverviewPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/dashboard/DashboardOverviewPage.tsx) (real API KPIs + Initial Setup Checklist)
  - [`frontend/src/pages/branches/BranchManagementPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/branches/BranchManagementPage.tsx) (added full Department & Service creation per branch)
  - [`frontend/src/pages/counters/CounterManagementPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/counters/CounterManagementPage.tsx)
  - [`frontend/src/pages/staff/StaffManagementPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/staff/StaffManagementPage.tsx)
  - [`frontend/src/pages/admin/CommunicationDashboardPage.tsx`](file:///c:/Manish/Smart%20Queue/frontend/src/pages/admin/CommunicationDashboardPage.tsx)
- **Verification:** Verified zero hardcoded UUIDs or fake KPIs remain; `npm test` (59/59) and `npm run build` (0 errors) passed.
