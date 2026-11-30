# SMART QUEUE 2.0 — FEATURES & MODULES SPECIFICATION

## 1. Module Breakdown

Smart Queue 2.0 consists of 6 primary functional subsystems:

```mermaid
flowchart TD
    SQ[Smart Queue 2.0 Platform]
    SQ --> M1[1. Queue Operations Engine]
    SQ --> M2[2. Appointment & Slot Engine]
    SQ --> M3[3. Statistical Intelligence Subsystem]
    SQ --> M4[4. Omnichannel Communication & IVR]
    SQ --> M5[5. Enterprise Administration & RBAC]
    SQ --> M6[6. Automated Background Sweeps]
```

---

## 2. Detailed Module Descriptions

### Module 1: Queue Operations Engine
- **Token Generation:** Configurable service prefixes (e.g., `A`, `B`, `CS`) with daily sequence numbers reset at midnight UTC.
- **Priority Tiering:** Deterministic priority weights (Emergency: 100, Critical: 80, Senior Citizen: 60, Disability: 60, Appointment: 40, Regular: 10).
- **Anti-Starvation Algorithm:** Automatically awards a $+20$ priority bonus to regular tickets waiting $\ge 45$ minutes.
- **State Machine Transitions:**
  $$\text{WAITING} \rightarrow \text{CALLED} \rightarrow \text{SERVING} \rightarrow \text{COMPLETED}$$
  Supports: `ON_HOLD`, `RESUME`, `CANCELLED`, `NO_SHOW`, and `TRANSFERRED`.
- **Public TV Display Feed:** High-contrast digital signage view that sanitizes all customer PII, outputting only token codes and counter numbers.

### Module 2: Appointment & Slot Engine
- **Calendar & Slot Booking:** Customer can book advance slots by date, time, and service.
- **Configurable Slot Capacity:** Multiple simultaneous customers per time slot protected by database compound uniqueness constraints (`slot_number`).
- **Instant Check-in:** Walk-in kiosk check-in transforms confirmed appointments into live queue tokens with priority appointment weighting.

### Module 3: Statistical Intelligence Subsystem (100% Pure TypeScript)
- **Waiting-Time Predictor:** Calculates wait times using active counter capacity, customer priority, and historical completion averages with automatic service baseline fallback ($N < 5$ samples).
- **Queue Demand Forecaster:** Projects arrivals over 30m, 1h, 2h, and 1-day horizons with Poisson 95% confidence intervals ($\lambda \pm 1.96\sqrt{\lambda}$) and branch-local timezone awareness.
- **Crowd Prediction Engine:** Computes branch utilization percentage and classifies density into `LOW`, `MODERATE`, `HIGH`, or `VERY_HIGH`.
- **Smart Counter Allocation Engine:** Advisory-only recommendation model with strict admin approval gates and stale revalidation checks.
- **No-Show Risk Engine:** Assesses cancellation probability using customer historical no-shows, lead time, and appointment timing without automated customer penalties.

### Module 4: Omnichannel Communication & IVR Voice
- **WhatsApp Cloud API Integration:** Official Meta Graph API v20.0 client supporting 6 pre-approved message templates, customer opt-in enforcement, and zero-cost sandbox simulation mode.
- **Bilingual Telephone IVR (English & Kannada):** Callers dial in and can select English or Kannada (`kn-IN`). Spoken announcements are rendered using Amazon Polly Aditi (`en-IN`) and verified Google Cloud Text-to-Speech (`Google.kn-IN-Standard-A` / `kn-IN`).
- **Cryptographic Webhook Security:** Timing-safe verification of Meta `X-Hub-Signature-256` and Twilio `X-Twilio-Signature`.

### Module 5: Enterprise Administration & RBAC
- **Multi-Tenant Hierarchy:** System Super Admin $\rightarrow$ Organization Admin $\rightarrow$ Branch Manager $\rightarrow$ Desk Staff $\rightarrow$ Customer.
- **Branch Management:** Operating hours, holidays, max capacity, and service assignments.
- **Audit Logging:** Comprehensive event trail recording actor, action, previous status, new status, and timestamp.

### Module 6: Automated Background Sweeps
- **Appointment No-Show Sweep:** Scans confirmed appointments whose slot time has passed by $>15$ minutes without check-in, transitioning them to `NO_SHOW`.
- **Counter Timeout Sweep:** Scans called tickets whose customers have not reported to the desk within 10 minutes, frees the counter desk, and marks the ticket `NO_SHOW`.
- **Idempotency:** Atomic conditional updates prevent duplicate event emissions during concurrent executions.
