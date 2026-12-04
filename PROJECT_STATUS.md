# Smart Queue 2.0 — Current Project Status

**Repository:** `https://github.com/MSK-2007/smart-management`  
**Supabase Project:** `wiigzqevdatsaxeauyxc`  
**Deployment Target:** Vercel (`https://smartqueuee.vercel.app`)  
**Status Date:** December 3, 2026  

---

## Architecture Summary

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS (`frontend/`)
- **Backend:** Node.js + Express + TypeScript (`backend/`, mounted at `/api/*` via `api/index.ts`)
- **Shared:** TypeScript domain types, enums, and Zod schemas (`shared/`)
- **Database & Realtime:** Supabase PostgreSQL with RLS, Auth, and Realtime (`supabase/migrations/`)

## Verification Summary

- **Automated Unit Tests:** **63 / 63 passing** (10 `shared` + 49 `backend` + 4 `frontend`).
- **Monorepo Build:** `tsc -b` + `vite build` (`1,695` modules) passing with `0` errors.
- **Live Supabase Verification:** Migrations applied (29 core/intelligence tables + 7 RPCs + Realtime publication for `queue_tickets` and `counters`). Onboarding, customer booking, staff queue lifecycle, and cross-tenant RLS isolation verified with isolated `SMOKETEST_*` records (all cleaned up).
- **Vercel Deployment:** Latest fixes (`2d34421`) are pushed to `origin/main` and awaiting live post-deploy verification on `https://smartqueuee.vercel.app`.

## Essential Documentation

- [`README.md`](file:///c:/Manish/Smart%20Queue/README.md)
- [`docs/ARCHITECTURE.md`](file:///c:/Manish/Smart%20Queue/docs/ARCHITECTURE.md)
- [`docs/DATABASE_SCHEMA.md`](file:///c:/Manish/Smart%20Queue/docs/DATABASE_SCHEMA.md)
- [`docs/AUTHENTICATION_AND_RBAC.md`](file:///c:/Manish/Smart%20Queue/docs/AUTHENTICATION_AND_RBAC.md)
- [`ENVIRONMENT_VARIABLES.md`](file:///c:/Manish/Smart%20Queue/ENVIRONMENT_VARIABLES.md)
- [`VERCEL_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Smart%20Queue/VERCEL_DEPLOYMENT_GUIDE.md)
- [`SUPABASE_SETUP_GUIDE.md`](file:///c:/Manish/Smart%20Queue/SUPABASE_SETUP_GUIDE.md)
- [`KNOWN_LIMITATIONS.md`](file:///c:/Manish/Smart%20Queue/KNOWN_LIMITATIONS.md)
