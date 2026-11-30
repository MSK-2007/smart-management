# SMART QUEUE 2.0 — DEPLOYMENT ARCHITECTURE

## 1. System Topology

Smart Queue 2.0 is designed as a hybrid serverless cloud application combining **Vercel** for globally distributed edge compute and static delivery with **Supabase** for managed database, authentication, and real-time pub/sub synchronization.

```mermaid
graph TB
    subgraph Clients ["Client Layer (End Users & Devices)"]
        Customer[Customer Portal<br/>Mobile/Desktop Web]
        Staff[Staff Desk & Kiosk<br/>Operator Workstations]
        Display[Public Digital Signage<br/>Smart TVs / Wall Displays]
        Caller[Telephone Callers<br/>IVR Voice Hotline]
    end

    subgraph VercelEdge ["Vercel Edge & Serverless Platform"]
        EdgeCDN[Vercel Global Edge Network<br/>Static Asset Caching & Brotli]
        ViteSPA[React 18 SPA Frontend<br/>Tailwind CSS & Lucide Icons]
        ServerlessAPI[Vercel Serverless Function<br/>Express.js API Layer]
    end

    subgraph ExternalGateways ["External Omnichannel Gateways"]
        Meta[Meta WhatsApp Cloud API<br/>Graph API v20.0]
        Twilio[Twilio Voice Gateway<br/>Amazon Polly + Google TTS]
    end

    subgraph SupabasePlatform ["Supabase Managed Cloud Platform"]
        AuthService[Supabase Auth<br/>JWT & GoTrue Engine]
        PostgreSQL[(PostgreSQL 15 Engine<br/>26 Relational Tables)]
        RLS[Row Level Security Engine<br/>Tenant & Branch Scoping]
        RealtimeEngine[Supabase Realtime<br/>WebSockets Pub/Sub Replication]
    end

    Customer --> EdgeCDN
    Staff --> EdgeCDN
    Display --> EdgeCDN

    EdgeCDN --> ViteSPA
    ViteSPA --> ServerlessAPI
    ViteSPA --> AuthService
    ViteSPA -.-> RealtimeEngine

    ServerlessAPI --> PostgreSQL
    Caller --> Twilio
    Twilio --> ServerlessAPI
    ServerlessAPI --> Meta

    PostgreSQL --- RLS
    PostgreSQL --- RealtimeEngine
```

---

## 2. Component Responsibilities

### 2.1 Frontend Tier (Vercel Global CDN)
- **Framework:** React 18 + TypeScript + Vite + Tailwind CSS.
- **Delivery:** Distributed across Vercel's global Anycast edge network.
- **Routing:** Client-side SPA routing (`react-router-dom`) with HTML5 History fallback via `vercel.json`.
- **State Management:** React Context + hooks for authentication and live queue status.

### 2.2 API & Intelligence Tier (Vercel Serverless Functions)
- **Framework:** Node.js 20 + Express.js + TypeScript.
- **Statelessness:** Zero persistent in-memory state; each invocation connects securely to Supabase using connection pooling.
- **Security:** Helmet HTTP headers, CORS origin whitelisting, Express rate limiting, and Zod input validation.
- **Intelligence Algorithms:** 100% pure TypeScript statistical models executing natively within Node.js.

### 2.3 Data & Realtime Tier (Supabase)
- **Engine:** PostgreSQL 15 with Row Level Security (RLS).
- **Authentication:** Supabase Auth issuing cryptographic RS256/HS256 JWT tokens verified by backend middleware.
- **Concurrency & Locking:** Unique compound indexes and atomic conditional queries ensure collision-free daily token generation and slot capacity protection.
- **Realtime Replication:** Realtime CDC (Change Data Capture) over WebSockets synchronizing staff counter events and digital display screens instantly.

---

## 3. High-Availability & Disaster Recovery

- **Stateless API Redundancy:** Serverless functions auto-scale from 0 to hundreds of concurrent instances on demand without provisioning latency.
- **Database Resilience:** Supabase managed backups and point-in-time recovery safeguard operational records against failure.
- **Sandbox Fallback:** If Meta or Twilio cloud services experience transient outages, the integrated simulator mode maintains full local queue desk operations without system interruption.
