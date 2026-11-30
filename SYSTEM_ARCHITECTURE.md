# SMART QUEUE 2.0 — SYSTEM ARCHITECTURE SPECIFICATION

## 1. Monorepo Structure

Smart Queue 2.0 is organized into clean, decoupled workspaces:

```
smart-queue-2/
├── frontend/             # React 18 + Vite + Tailwind CSS SPA
│   ├── src/
│   │   ├── components/  # Layout, ProtectedRoute, UI primitives
│   │   ├── context/     # AuthContext, ThemeContext
│   │   ├── pages/       # Auth, Admin, Staff, Customer, Display
│   │   └── App.tsx      # Application route definitions
├── backend/              # Node.js 20 + Express + TypeScript API
│   ├── src/
│   │   ├── config/      # Env & Supabase client singletons
│   │   ├── controllers/ # REST request handlers
│   │   ├── intelligence/# Statistical prediction engines
│   │   ├── integrations/# WhatsApp & Twilio IVR clients
│   │   ├── middleware/  # Auth, RBAC, Tenant, Scope, Error
│   │   ├── routes/      # Express API routers
│   │   └── services/    # Queue engine, appointment & audit services
├── shared/               # Shared domain entities & Zod validation
│   └── src/
│       ├── enums.ts     # Core domain enums
│       ├── types.ts     # TypeScript interface definitions
│       └── schemas.ts   # Zod validation schemas
├── supabase/             # Database migrations and seed fixtures
│   ├── migrations/      # SQL DDL migrations 001 through 004
│   └── seed/            # Seed data fixtures
├── docs/                 # Architectural deep-dive documentation
└── vercel.json           # Vercel deployment configuration
```

---

## 2. End-to-End Data Flow

```mermaid
sequenceDiagram
    autonumber
    actor Customer as Customer (Kiosk / Web)
    participant API as Backend REST API
    participant Queue as Queue Engine
    participant DB as Supabase PostgreSQL
    actor Staff as Desk Staff
    participant Display as TV Signage Display

    Customer->>API: POST /api/v1/queue/tickets (Issue Walk-In)
    API->>Queue: generateTokenNumber(branchId, serviceId)
    Queue->>DB: Atomic sequence increment & insert queue_tickets
    DB-->>Queue: Ticket A-101 created
    Queue-->>API: Ticket details with position & wait estimate
    API-->>Customer: Returns Token A-101

    Staff->>API: POST /api/v1/queue/staff/call-next (Counter 1)
    API->>Queue: callNextTicket(counterId, staffId)
    Queue->>DB: Update ticket status to CALLED & set counter current_ticket_id
    DB->>Display: Realtime replication broadcasts update
    Display->>Display: Displays Token A-101 at Counter 1
    API-->>Staff: Ticket A-101 called to desk

    Staff->>API: POST /api/v1/queue/staff/tickets/A-101/start
    API->>Queue: startService(ticketId)
    Queue->>DB: Update status to SERVING
    Staff->>API: POST /api/v1/queue/staff/tickets/A-101/complete
    API->>Queue: completeService(ticketId)
    Queue->>DB: Update status to COMPLETED, free Counter 1
```

---

## 3. Core Database Entities & Relationships

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ BRANCHES : owns
    BRANCHES ||--o{ DEPARTMENTS : contains
    DEPARTMENTS ||--o{ SERVICES : offers
    BRANCHES ||--o{ COUNTERS : operates
    COUNTERS }o--o{ SERVICES : serves
    BRANCHES ||--o{ STAFF : employs
    CUSTOMERS ||--o{ QUEUE_TICKETS : holds
    SERVICES ||--o{ QUEUE_TICKETS : categorizes
    COUNTERS ||--o{ QUEUE_TICKETS : serves
    QUEUE_TICKETS ||--o{ QUEUE_EVENTS : audits
    CUSTOMERS ||--o{ APPOINTMENTS : books
    SERVICES ||--o{ APPOINTMENTS : schedules
```

---

## 4. Concurrency & Collision-Free Guarantees
- **Daily Sequence Numbering:** Secured via an immutable UTC date database index:
  `CREATE UNIQUE INDEX idx_queue_tickets_daily_unique ON public.queue_tickets (branch_id, public.immutable_utc_date(issued_at), ticket_number);`
- **Appointment Slot Capacity:** Guarded by unique constraint:
  `CREATE UNIQUE INDEX idx_appointments_slot_unique ON public.appointments (branch_id, service_id, appointment_date, start_time, slot_number);`
- **Counter Claiming:** Guarded by checking that `counters.status == 'AVAILABLE'` and `current_ticket_id IS NULL` before calling next ticket.
