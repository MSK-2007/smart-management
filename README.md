# Smart Queue 2.0 — Enterprise Queue Management System

A multi-tenant, cloud-native enterprise queue management and branch orchestration platform.

## Architecture

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React
- **Backend:** Node.js, Express, TypeScript, Zod Validation, Supabase Client
- **Database:** Supabase PostgreSQL with Row Level Security (RLS)
- **Authentication:** Supabase Auth with JWT and RBAC Middleware
- **Deployment:** Vercel (SPA Frontend + Serverless Backend) & Supabase

---

## Project Structure

```
smart-queue-2/
├── frontend/             # Enterprise React dashboard & UI components
│   ├── src/
│   │   ├── components/   # Reusable UI (Button, Input, Card, Modal, Tabs, Select)
│   │   ├── context/      # AuthContext & ThemeContext
│   │   ├── pages/        # Dashboard, Branches, Counters, Staff, Organizations, Settings
│   │   └── lib/          # API client and Supabase initialization
│   ├── package.json
│   └── vite.config.ts
├── backend/              # Express TypeScript REST API
│   ├── src/
│   │   ├── config/       # Environment validation & Supabase admin client
│   │   ├── controllers/  # Auth, Branch, Counter, Staff, Org, Department controllers
│   │   ├── middleware/   # Authenticate, RBAC, Tenant isolation, Branch scope, Rate limit
│   │   ├── routes/       # API v1 routes
│   │   ├── services/     # Business logic & Audit logging
│   │   └── backend.test.ts # Automated RBAC and tenant isolation tests
│   ├── package.json
│   └── tsconfig.json
├── shared/               # Shared domain package
│   ├── src/
│   │   ├── enums.ts      # UserRole, CounterStatus, QueueTicketStatus, PriorityLevel
│   │   ├── types.ts      # TypeScript interfaces for all 19 relational entities
│   │   └── schemas.ts    # Zod schemas for request validation
│   ├── package.json
│   └── tsconfig.json
├── supabase/
│   ├── migrations/       # Complete production PostgreSQL schema & RLS policies
│   └── seed/             # Seed data with demo organizations, branches, and counters
├── docs/                 # System architecture and database specifications
├── PHASE_01_COMPLETION_REPORT.md # Detailed Phase 01 completion report
└── README.md
```

---

## Quick Start

### 1. Environment Configuration

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Set your Supabase credentials:
- `SUPABASE_URL`: Your Supabase Project URL
- `SUPABASE_ANON_KEY`: Public Anon Key (safe for frontend)
- `SUPABASE_SERVICE_ROLE_KEY`: Service Role Key (server-side ONLY)

### 2. Install & Build

```bash
# Build all packages (shared, backend, frontend)
npm run build

# Run automated tests
npm test
```

### 3. Development Mode

```bash
# Start backend API (port 5000)
npm run dev:backend

# Start frontend Vite server (port 5173)
npm run dev:frontend
```

---

## Roles & Access Control

- **SUPER ADMIN:** Master system controller across organizations.
- **ADMIN:** Organization tenant manager (branches, services, staff, counters).
- **BRANCH MANAGER:** Branch controller (counter and shift allocations).
- **STAFF:** Counter desk operator.
- **CUSTOMER:** Public booking and token generation.

---

## Phase Roadmap

- [x] **Phase 01: Foundation, Database & Authentication** (Complete)
- [ ] **Phase 02: Complete Queue Management System** (Awaiting user approval)
- [ ] **Phase 03: Intelligence, Automation & Communication**
- [ ] **Phase 04: Analytics, Security, Testing & Deployment**
