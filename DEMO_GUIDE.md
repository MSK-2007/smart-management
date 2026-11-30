# SMART QUEUE 2.0 — DEMONSTRATION & PRESENTATION GUIDE
## Comprehensive Step-by-Step Walkthrough for Evaluation

This guide outlines a recommended 15-step demonstration sequence showcasing every major capability of Smart Queue 2.0 for academic review and technical evaluation.

---

## 1. Demonstration Sequence Overview

| Step | Feature Demonstrated | Screen / Route | Target Persona | Key Observation |
|---|---|---|---|---|
| **1** | Multi-Role Authentication | `/login` | Admin / Staff / Customer | Secure Supabase Auth with JWT token verification. |
| **2** | Executive Overview Dashboard | `/admin/dashboard` | Administrator | Live queue counters, throughput stats, and quick links. |
| **3** | Organization & Multi-Branch Setup | `/admin/branches` | Admin / Manager | Multi-tenant isolation and branch-level operating hours. |
| **4** | Service & Counter Configuration | `/admin/counters` | Branch Manager | Mapping service categories, counters, and staff assignments. |
| **5** | Customer Walk-in Token Generation | `/customer/walk-in` | Customer | Instant token issue with deterministic sequence & service prefix. |
| **6** | Customer Live Ticket Tracking | `/customer/ticket/:id` | Customer | Dynamic queue position meter and estimated wait time. |
| **7** | Public Digital TV Queue Display | `/display/:branchId` | Public / Waiting Lounge | Clean, high-contrast display; strictly zero customer PII exposed. |
| **8** | Staff Counter Desk Operations | `/admin/staff-queue` | Desk Staff | Call Next, Recall, Start Service, Complete Service. |
| **9** | Advanced Counter Actions | `/admin/staff-queue` | Desk Staff | Ticket Hold, Resume, and Cross-Department Transfer. |
| **10**| Customer Appointment Booking | `/customer/book-appointment` | Customer | Calendar slot picker with strict capacity enforcement. |
| **11**| Appointment Check-in | `/customer` | Customer | Converts confirmed appointment into live queue ticket. |
| **12**| Intelligence & Crowd Meter | `/admin/intelligence` | Administrator | Real-time queue-demand crowd density & arrival forecasts. |
| **13**| Smart Counter Allocation | `/admin/intelligence` | Administrator | Advisory bottleneck detection & admin approval workflows. |
| **14**| Omnichannel Communication Simulator| `/admin/communications` | Administrator | Interactive WhatsApp message preview & Twilio IVR speech in English & Kannada. |
| **15**| Automated No-Show Sweeps | `/admin/communications` | Administrator | One-click background sweep for expired appointments & timeouts. |

---

## 2. Detailed Step-by-Step Script

### Step 1: Authentication & Access Control
1. Navigate to `http://localhost:5173/login`.
2. Demonstrate logging in with an Administrative account.
3. Point out role badges, token persistence in session, and automatic routing to `/admin/dashboard`.

### Step 2: Customer Walk-in Token Issuance
1. Open an incognito browser window and visit `http://localhost:5173/customer/walk-in`.
2. Select the branch (e.g., **Indiranagar Central**) and service (e.g., **Account Opening**).
3. Enter customer name: `Rahul Sharma` and phone `9876543210`.
4. Click **Issue Queue Ticket**.
5. Observe instant token generation: `A-101` issued with daily sequence number and estimated wait.

### Step 3: Public Digital TV Display (No PII)
1. Open a new tab at `http://localhost:5173/display/<branchId>`.
2. Highlight how the screen is optimized for large wall-mounted TVs:
   - High-contrast visual hierarchy.
   - Shows token number (`A-101`) and assigned counter (`Counter 1`).
   - Customer name, phone, and private information are strictly omitted for privacy compliance.

### Step 4: Staff Queue Operations
1. Return to the Staff / Admin session and go to `/admin/staff-queue`.
2. Select **Counter 1**.
3. Click **Call Next**: Token `A-101` is announced and moves to `CALLED`.
4. Check the TV display tab: it updates in real time to show `A-101` at Counter 1!
5. Demonstrate clicking **Start Service** (status transitions to `SERVING`).
6. Click **Complete Service** (counter returns to available).

### Step 5: Advanced Intelligence Dashboard
1. Go to `/admin/intelligence`.
2. Review the **Queue-Demand-Based Crowd Meter**: shows real-time utilization % and level (`LOW`, `MODERATE`, `HIGH`, `VERY_HIGH`).
3. Review the **Arrival Demand Forecast**: multi-horizon projection (30M, 1H, 2H, DAY) with Poisson 95% confidence bounds.
4. Review **Smart Counter Recommendations**: advisory suggestion to open an additional desk when workload exceeds threshold.
5. Demonstrate approving a recommendation: desk status updates to `AVAILABLE` and logs into audit history.

### Step 6: Omnichannel Communication & IVR Voice
1. Go to `/admin/communications`.
2. On the **WhatsApp Cloud API** tab:
   - Select template `your_turn_alert`.
   - Click **Send Simulated WhatsApp Message**.
   - Review formatted chat bubble preview and simulated `sim_wamid_...` ID.
3. On the **Twilio IVR Voice Portal** tab:
   - Select **Kannada (ಕನ್ನಡ)**.
   - Enter token `101` and click **Run IVR Voice Call Simulation**.
   - Inspect the synthesized speech transcript in Kannada and generated TwiML `<Say voice="Google.kn-IN-Standard-A" language="kn-IN">`.

### Step 7: Automated No-Show Sweep
1. On the **Automated Sweeps** tab:
   - Click **Trigger Appointment No-Show Sweep**.
   - Observe execution summary: records scanned, appointments transitioned to `NO_SHOW` (15-min grace threshold), and execution time logged in milliseconds.
