# Smart Queue 2.0 — Intelligence Engine Architecture

## 1. Overview

Smart Queue 2.0 incorporates a 100% pure TypeScript statistical intelligence engine built directly into the Node.js backend. In compliance with enterprise constraints, the system relies on genuine PostgreSQL data and deterministic statistical mechanics without Python, Flask, FastAPI, or opaque external AI dependencies.

## 2. Component Architecture

```mermaid
flowchart TD
    subgraph Data Layer [Supabase PostgreSQL Source of Truth]
        QT[queue_tickets]
        AP[appointments]
        CS[counters & counter_services]
        CP[customer_preferences]
    end

    subgraph Intelligence Engine [backend/src/intelligence]
        WTP[waitingTimePredictor.ts]
        QFE[queueForecastEngine.ts]
        CPE[crowdPredictionEngine.ts]
        CAE[counterAllocationEngine.ts]
        PE[priorityEngine.ts]
        NSRE[noShowRiskEngine.ts]
        IS[intelligenceService.ts]
    end

    subgraph Presentation & Control [Frontend & APIs]
        IDP[IntelligenceDashboardPage.tsx]
        CDP[CommunicationDashboardPage.tsx]
        REST[/api/v1/intelligence/*]
    end

    QT --> WTP
    QT --> QFE
    AP --> QFE
    QT --> CPE
    CS --> CAE
    QT --> CAE
    QT --> PE
    AP --> NSRE
    CP --> NSRE

    WTP --> IS
    QFE --> IS
    CPE --> IS
    CAE --> IS
    PE --> IS
    NSRE --> IS

    IS --> REST
    REST --> IDP
    REST --> CDP
```

## 3. Core Modules

| Module | Purpose | Source File |
|---|---|---|
| **Waiting-Time Predictor** | Computes queue wait time using active counter capacity, customer priority, and historical rolling averages. | `backend/src/intelligence/waitingTimePredictor.ts` |
| **Queue Demand Forecaster** | Projects arrivals over 30m, 1h, 2h, and 1-day horizons with Poisson 95% confidence intervals. | `backend/src/intelligence/queueForecastEngine.ts` |
| **Crowd Prediction Engine** | Computes branch utilization rate and classifies density (LOW, MODERATE, HIGH, VERY_HIGH). | `backend/src/intelligence/crowdPredictionEngine.ts` |
| **Counter Allocation Engine** | Evaluates workload distribution, identifies bottlenecks, and suggests counter openings/closings with administrative approval gates. | `backend/src/intelligence/counterAllocationEngine.ts` |
| **Priority & Anti-Starvation Engine** | Maintains deterministic priority tiering and awards a +20 anti-starvation boost to regular tickets waiting >45 minutes. | `backend/src/intelligence/priorityEngine.ts` |
| **No-Show Risk Engine** | Assesses appointment cancellation risk based on past history, lead time, and booking slot patterns. | `backend/src/intelligence/noShowRiskEngine.ts` |
| **Unified Intelligence Coordinator** | Aggregates all engine telemetry into single REST payload for the administrative dashboard. | `backend/src/intelligence/intelligenceService.ts` |

## 4. Confidence & Fallback Guarantees

Every prediction is accompanied by a confidence metric:
- **Baseline Mode ($N < 5$ samples):** When insufficient historical data exists, the engine safely falls back to standard service duration configured in the database (`estimated_duration_minutes`) with a conservative 0.50 confidence score.
- **Calibrated Mode ($N \ge 20$ samples):** When abundant historical samples exist, confidence scales dynamically up to 0.92, factoring in variance and operational outlier trimming.
