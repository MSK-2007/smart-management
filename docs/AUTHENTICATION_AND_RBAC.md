# Smart Queue 2.0 — Authentication & Role-Based Access Control (RBAC)

## 1. Authentication Architecture

Smart Queue 2.0 integrates Supabase Auth as the identity provider while maintaining a normalized `public.profiles` database table and server-side verification middleware:

- **Frontend Auth:**
  - Supabase client initialized strictly using `VITE_SUPABASE_ANON_KEY` and `VITE_SUPABASE_URL`.
  - Service-role keys are **never** bundled or exposed to frontend code.
  - `AuthContext.tsx` handles session lifecycle, automatic token refreshing, and role synchronization.
- **Backend Auth:**
  - `authenticate` middleware inspects `Authorization: Bearer <token>`.
  - Cryptographically verifies token validity with Supabase Auth admin client.
  - Queries `public.profiles` directly to retrieve true database role.
  - Attaches verified `AuthenticatedUser` object to Express `req.user`.

---

## 2. Role Hierarchy & Matrix

| Capability | SUPER_ADMIN | ADMIN | BRANCH_MANAGER | STAFF | CUSTOMER |
|---|:---:|:---:|:---:|:---:|:---:|
| **Manage Organizations** | Full | - | - | - | - |
| **System Settings** | Full | Org Scope | - | - | - |
| **Manage Branches** | Full | Org Scope | - | - | - |
| **Branch Operating Hours & Holidays** | Full | Org Scope | View | View | View |
| **Manage Departments & Services** | Full | Org Scope | View | View | View |
| **Configure Counters** | Full | Org Scope | Assigned Branch | View | - |
| **Update Counter Status** (Break, Online) | Full | Org Scope | Assigned Branch | Assigned Counter | - |
| **Add / Edit Staff** | Full | Org Scope | View | - | - |
| **Assign Staff to Counter** | Full | Org Scope | Assigned Branch | - | - |
| **Call / Serve Queue Tokens (Phase 02)** | Full | Org Scope | Assigned Branch | Assigned Counter | - |
| **Book Appointments & Generate Tokens** | Full | Full | Full | Full | Own Tickets |
| **View Audit Logs** | Full | Org Scope | - | - | - |

---

## 3. Defense-In-Depth Security Principles

1. **Never Trust Browser Claims:**
   All role-sensitive mutations (branch creation, counter status change, staff assignments) check server-side session claims from PostgreSQL `profiles` and `organization_members` tables.

2. **Organization Isolation:**
   Every request must either target the user's registered organization, or originate from a verified `SUPER_ADMIN`. Cross-tenant data access attempts return `HTTP 403 Forbidden`.

3. **Branch Scope Isolation:**
   Staff and Branch Managers are strictly locked to their assigned branch. A staff member assigned to Branch A cannot update counters or call tokens at Branch B.
