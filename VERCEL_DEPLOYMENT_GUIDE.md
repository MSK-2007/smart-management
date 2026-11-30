# SMART QUEUE 2.0 — VERCEL DEPLOYMENT GUIDE

## 1. Architecture Overview

Smart Queue 2.0 is designed for high-availability cloud deployment using **Vercel** for hosting the React frontend SPA and the serverless Express API layer, connected to **Supabase** for managed PostgreSQL, Auth, and Realtime synchronization.

```mermaid
flowchart LR
    subgraph Vercel Edge & Cloud
        User[Browser / Kiosk Client] --> CDN[Vercel Global CDN]
        CDN --> SPA[React 18 + Vite SPA<br/>frontend/dist]
        User --> API[Vercel Serverless Function<br/>api/index.ts -> Express]
    end

    subgraph Supabase Managed Platform
        API --> DB[(Supabase PostgreSQL + RLS)]
        User --> Auth[Supabase Auth JWT]
        User -.-> Realtime[Supabase Realtime WebSocket]
    end
```

---

## 2. Prerequisites

1. A [Vercel](https://vercel.com) account.
2. A [Supabase](https://supabase.com) production project.
3. Node.js 20+ and Git.

---

## 3. Step-by-Step Deployment Instructions

### Step 1: Push Repository to GitHub/GitLab
Ensure your monorepo repository is committed and pushed to your remote Git provider:
```bash
git add .
git commit -m "feat: complete Smart Queue 2.0 deployment readiness"
git push origin main
```

### Step 2: Import Project in Vercel
1. Log in to Vercel dashboard and click **Add New... -> Project**.
2. Select your `smart-queue-2` repository.
3. In **Build & Development Settings**:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `frontend/dist`
   - **Install Command:** `npm install`

### Step 3: Configure Environment Variables in Vercel
Under **Settings -> Environment Variables**, add:
- `NODE_ENV`: `production`
- `SUPABASE_URL`: `https://<your-project-id>.supabase.co`
- `SUPABASE_ANON_KEY`: `<your-supabase-anon-key>`
- `SUPABASE_SERVICE_ROLE_KEY`: `<your-supabase-service-role-key>`
- `CORS_ORIGIN`: `https://<your-vercel-domain>.vercel.app`
- `API_PREFIX`: `/api/v1`
- `VITE_SUPABASE_URL`: `https://<your-project-id>.supabase.co`
- `VITE_SUPABASE_ANON_KEY`: `<your-supabase-anon-key>`
- `VITE_API_URL`: `https://<your-vercel-domain>.vercel.app/api/v1`

*(See `ENVIRONMENT_VARIABLES.md` for full parameter definitions)*

### Step 4: Deploy and Verify
1. Click **Deploy**. Vercel will execute the monorepo build:
   - Compiles shared packages (`@smart-queue/shared`).
   - Compiles backend TypeScript.
   - Bundles frontend assets into `frontend/dist`.
2. Once deployed, verify:
   - `https://<your-domain>.vercel.app/` loads the Customer Portal.
   - `https://<your-domain>.vercel.app/admin` loads the Admin Console.
   - `https://<your-domain>.vercel.app/api/v1/public/display/<branch-id>` returns sanitized JSON feed.

---

## 4. Serverless Operation & Statelessness

- **Stateless Handlers:** The Express backend contains zero in-memory locks or local filesystems. All token generation, counter updates, and recommendations persist directly in Supabase PostgreSQL.
- **Serverless Timeouts:** All API routes are optimized to complete within standard 10-second Vercel serverless execution limits.
- **Background Sweeps:** Scheduled automated sweeps (such as appointment no-show transitions) can be invoked periodically via Vercel Cron (`cron` schedule in `vercel.json`) or Supabase `pg_cron` extensions.
