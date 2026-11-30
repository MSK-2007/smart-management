# Smart Queue 2.0 — Database Documentation

## Migrations Overview

The database migrations are located in `supabase/migrations/`:
- `20261130000001_initial_schema.sql`: DDL for all 19 relational tables, custom PostgreSQL ENUMs, UUID primary keys, indexes, triggers, and foreign keys.
- `20261130000002_rls_and_policies.sql`: Enables PostgreSQL Row Level Security (RLS) on all 19 tables with security-definer helper functions.
- `supabase/seed/seed.sql`: Realistic seed fixtures with sample enterprise organizations, branches, operating hours, departments, counters, services, and staff.

---

## Entity Relationship Overview

```
organizations (1) ───< (M) branches (1) ───< (M) departments (1) ───< (M) services
       │                      │                                            │
       │                      └───< (M) counters ──────────────────────────┤ (counter_services)
       │                                   │                               │
       ├───< (M) organization_members      │ (counter_id)                  │
       │                                   │                               │
       └───< (M) staff ───< staff_assignments                              │
                   │                                                       │
                   └──────────────────< queue_tickets >────────────────────┘
                                             │
                                             └───< (M) queue_events
```

---

## Detailed Table Reference

| Table Name | Primary Key | Foreign Keys | Index Fields | Purpose |
|---|---|---|---|---|
| `profiles` | `id` (UUID -> `auth.users.id`) | `auth.users(id)` | `email`, `role` | Extends Supabase auth accounts with names, verified role, phone, and metadata. |
| `organizations` | `id` (UUID) | - | `slug`, `code` | Root enterprise tenant entity. |
| `organization_members` | `id` (UUID) | `organizations(id)`, `profiles(id)` | `user_id`, `organization_id` | Maps users to organizations with role and primary flag. |
| `branches` | `id` (UUID) | `organizations(id)` | `organization_id`, `code` | Physical service branches with address and contacts. |
| `branch_settings` | `id` (UUID) | `branches(id)` | `branch_id` | JSONB weekly operating hours, holidays, and waiting-time algorithm mode. |
| `departments` | `id` (UUID) | `organizations(id)`, `branches(id)` | `branch_id`, `organization_id` | Branch functional units. |
| `counters` | `id` (UUID) | `organizations(id)`, `branches(id)`, `departments(id)` | `branch_id`, `status` | Physical service desks with operational state. |
| `staff` | `id` (UUID) | `profiles(id)`, `organizations(id)`, `branches(id)` | `branch_id`, `user_id`, `organization_id` | Staff employee records with employee ID and skills. |
| `staff_assignments` | `id` (UUID) | `staff(id)`, `counters(id)` | `staff_id`, `counter_id`, `is_active` | Tracks current shift counter assignment. |
| `service_categories`| `id` (UUID) | `organizations(id)` | `organization_id` | Grouping categories for services. |
| `services` | `id` (UUID) | `organizations(id)`, `departments(id)`, `service_categories(id)` | `department_id`, `organization_id` | Services offered with duration estimates and daily limits. |
| `counter_services` | `(counter_id, service_id)` | `counters(id)`, `services(id)` | PK composite | Many-to-many counter service matrix. |
| `customers` | `id` (UUID) | `organizations(id)`, `profiles(id)` (nullable) | `phone`, `organization_id`, `user_id` | Customer details for walk-in and registered visitors. |
| `customer_preferences` | `id` (UUID) | `customers(id)` | `customer_id` | Language and communication channel opt-ins. |
| `queue_tickets` | `id` (UUID) | Org, Branch, Dept, Service, Customer, Counter, Staff | `branch_id`, `status`, `created_at`, `priority_score` | Core ticket record with daily sequence and service timestamps. |
| `queue_events` | `id` (UUID) | `queue_tickets(id)`, `profiles(id)`, `counters(id)` | `ticket_id`, `created_at` | Append-only event history of ticket status transitions. |
| `notifications` | `id` (UUID) | `organizations(id)`, `customers(id)`, `queue_tickets(id)` | `status`, `customer_id` | Outbound communication notifications. |
| `notification_logs` | `id` (UUID) | `notifications(id)` | `notification_id` | Delivery tracking and retry response logs. |
| `system_settings` | `id` (UUID) | `organizations(id)` (nullable for global) | `key` | Key-value settings with public visibility flags. |
| `audit_logs` | `id` (UUID) | `organizations(id)`, `profiles(id)` | `organization_id`, `user_id`, `created_at` | Immutable audit trail for administrative operations. |
