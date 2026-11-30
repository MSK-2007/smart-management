# SMART QUEUE 2.0 — PROJECT OVERVIEW
## Enterprise Multi-Tenant Queue Management & Automation Platform

### 1. Executive Summary
**Smart Queue 2.0** is an enterprise-grade queue management, appointment booking, and crowd intelligence system built from the ground up to eliminate physical waiting lines in high-volume environments (banks, hospitals, government service centers, and retail stores).

By combining real-time customer tracking, pure TypeScript statistical arrival forecasting, advisory counter balancing, bilingual telephony (English and Kannada), and automated grace-period sweeps, Smart Queue 2.0 dramatically reduces customer wait times and boosts desk staff throughput.

---

### 2. Core Problem Solved
Traditional queue management systems suffer from several chronic issues:
1. **Unpredictable Customer Wait Times:** Static FIFO queues fail to account for priority patients, complex service times, or sudden surges.
2. **Staff Bottlenecks & Desk Idle Time:** Desk reallocations are manual and reactive, leading to empty desks while customer lines stretch out the door.
3. **No-Show Wastage:** Up to 25% of booked appointments result in no-shows, leaving staff idle while walk-in customers wait.
4. **Language & Digital Barriers:** Non-smartphone or rural users cannot easily check queue status in their native language.
5. **Privacy Breaches:** Digital screens often expose private customer names on public TV monitors.

---

### 3. Key Differentiators of Smart Queue 2.0
- **100% Pure TypeScript & Node.js Intelligence:** Zero external Python AI bloat; real mathematical queue models running directly on database telemetry.
- **Privacy-Preserving Public Displays:** Public waiting lounge screens strictly exclude customer names and contact details, showing only token codes and counter numbers.
- **Native Bilingual Telephony (English & Kannada):** Callers can dial a hotline, press 2 for Kannada, and hear real-time status synthesized via Google Cloud Text-to-Speech (`Google.kn-IN-Standard-A`).
- **Safe Omnichannel Sandbox:** Safe simulator modes for Meta WhatsApp Cloud API and Twilio IVR prevent accidental billable API dispatches during testing and evaluation.
- **Automated Anti-Starvation:** Regular customers waiting $>45$ minutes automatically receive a $+20$ priority score boost to prevent high-priority walk-ins from indefinitely pushing them back.
- **Vercel + Supabase Ready:** Architected for serverless deployments on Vercel paired with managed Supabase PostgreSQL.

---

### 4. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, React Router |
| **Backend API** | Node.js 20, Express.js, TypeScript, Helmet, CORS, Express Rate Limit |
| **Data & Auth** | Supabase PostgreSQL 15, Supabase Auth (JWT), Supabase Realtime (WebSockets) |
| **Validation** | Zod (End-to-End type validation in `@smart-queue/shared`) |
| **External Gateways** | Meta WhatsApp Cloud API (Graph v20.0), Twilio Voice (Amazon Polly & Google TTS) |
| **Testing** | Node.js Native Test Runner (`node:test`, `node:assert`) |
| **Deployment** | Vercel Serverless Functions + Vercel Edge CDN + Supabase Managed Cloud |
