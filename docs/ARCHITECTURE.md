# Smart Queue 2.0 — Architecture & System Design (Phase 01)

## 1. High-Level Architecture Overview

Smart Queue 2.0 is an enterprise multi-tenant queue orchestration platform built using a clean monorepo architecture:

```
smart-queue-2/
├── frontend/             # React 18 + Vite + TypeScript + Tailwind CSS (SPA)
├── backend/              # Node.js + Express + TypeScript + Zod + Supabase Client
├── shared/               # Shared TypeScript domain types, enums & Zod validation schemas
├── supabase/
│   ├── migrations/       # Production PostgreSQL migrations & Row-Level Security (RLS)
│   ├── seed/             # Enterprise seed fixtures & demo multi-branch data
│   └── functions/        # Database triggers & security definer functions
├── docs/                 # Architectural & API specifications
└── README.md
```

---

## 2. Technology Stack

| Layer | Technology | Rationale |
|---|---|---|
| **Frontend** | React 18, Vite, TypeScript | Ultra-fast client-side SPA rendering with type safety |
| **Styling** | Tailwind CSS + CSS Variables | Enterprise design system with seamless dark & light theme modes |
| **Icons** | Lucide React | High quality consistent iconography across operational dashboards |
| **Backend** | Node.js, Express, TypeScript | High-performance asynchronous API layer with type safety |
| **Validation** | Zod (in shared package) | Single source of truth for runtime validation on both client and server |
| **Database** | Supabase PostgreSQL | Enterprise relational database with UUID primary keys and RLS |
| **Authentication** | Supabase Auth (JWT + BCrypt) | Secure cryptographic session persistence, refresh tokens, role enforcement |
| **Security** | Helmet, CORS, Rate Limiters, RLS | Defense-in-depth isolation across organizations and branches |

---

## 3. Multi-Tenant Organization Isolation

Smart Queue 2.0 implements strict tenant isolation using two complementary security boundaries:

1. **Database Layer (Supabase PostgreSQL Row Level Security):**
   - Every tenant table contains an `organization_id` foreign key.
   - RLS security definer functions (`is_org_member`, `is_org_admin`, `is_super_admin`) ensure that tenant users cannot query or mutate records outside their primary organization.

2. **Application API Middleware Layer:**
   - `authenticate`: Extracts JWT from `Authorization: Bearer <token>`, validates signature with Supabase Auth, queries database for verified role and organization. Never trusts claims provided by browser client.
   - `requireRole([roles])`: Validates hierarchy. `SUPER_ADMIN` has global privileges, `ADMIN` manages organization, `BRANCH_MANAGER` and `STAFF` operate within branches.
   - `requireOrgAccess()`: Inspects `organizationId` parameter/body and rejects requests attempting cross-tenant access with HTTP 403 Forbidden.
   - `requireBranchAccess()`: Restricts staff and branch managers strictly to their assigned branch.

---

## 4. Database Schema Structure (19 Tables)

1. `profiles`: Extends `auth.users` with personal identity, role, and activity state.
2. `organizations`: Tenant companies/agencies using the platform.
3. `organization_members`: Junction linking user profiles to organizations with assigned roles.
4. `branches`: Physical locations offering queue services.
5. `branch_settings`: Weekly operating hours, holidays, wait calculation mode, capacity.
6. `departments`: Functional divisions within branches (e.g., Inquiries, Billing).
7. `counters`: Service desks tracking operational statuses (`AVAILABLE`, `OCCUPIED`, `BREAK`, `OFFLINE`).
8. `staff`: Staff records linking users to branches, departments, and employee IDs.
9. `staff_assignments`: Active shift bindings connecting staff to counters.
10. `service_categories`: Classification of services.
11. `services`: Specific offerings with time estimates and daily ticket limits.
12. `counter_services`: Many-to-many mapping between counters and supported services.
13. `customers`: Customer records (both registered and walk-in).
14. `customer_preferences`: Language, notifications (SMS, WhatsApp, IVR).
15. `queue_tickets`: Relational tickets tracking states, priority scores, and service timestamps.
16. `queue_events`: Event-sourcing log tracking state transitions and audit actors.
17. `notifications`: Outbound communication queue.
18. `notification_logs`: Delivery attempts, responses, and errors.
19. `system_settings` & `audit_logs`: Configuration and administrative audit trail.
