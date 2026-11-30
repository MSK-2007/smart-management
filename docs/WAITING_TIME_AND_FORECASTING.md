# Waiting-Time Prediction & Demand Forecasting

## 1. Waiting-Time Prediction Model

### 1.1 Mathematical Formulation
The predicted wait time $T_{\text{wait}}$ for ticket $i$ is evaluated as:

$$T_{\text{wait}} = \max\left(1, \left\lfloor \frac{\text{Position}_i \times \bar{S}}{\max(1, C_{\text{active}})} - B_{\text{priority}} \right\rceil\right)$$

Where:
- $\text{Position}_i$: Number of preceding waiting tickets ahead of ticket $i$ for the target service or department.
- $\bar{S}$: Average service completion duration (minutes), computed from the last 20 completed tickets for that service.
- $C_{\text{active}}$: Count of counters currently active (`status != 'OFFLINE'`) mapped to the target service.
- $B_{\text{priority}}$: Dynamic priority reduction deduction:
  - `EMERGENCY`: -20 min
  - `CRITICAL`: -12 min
  - `SENIOR_CITIZEN`: -5 min
  - `DISABILITY`: -5 min
  - `APPOINTMENT`: -3 min
  - `REGULAR`: 0 min

### 1.2 Confidence Scoring
Confidence $C \in [0.50, 0.92]$ is derived from sample availability:

$$C = \begin{cases} 
0.50 & \text{if } N < 5 \text{ (Service Baseline Fallback)} \\
0.50 + 0.42 \times \min\left(1, \frac{N - 5}{15}\right) & \text{if } N \ge 5
\end{cases}$$

---

## 2. Queue Demand Forecasting

### 2.1 Multi-Horizon Projections
The demand forecasting engine projects visitor arrival counts across four operational horizons:
- `30M` (Immediate next 30 minutes)
- `1H` (Next 60 minutes)
- `2H` (Next 120 minutes)
- `DAY` (Total projected daily volume)

### 2.2 Hybrid Arrival Formula
Demand is calculated by blending historical day-of-week / hour-of-day Poisson bins with confirmed appointment commitments:

$$\lambda_{\text{predicted}} = \text{round}\left(0.7 \times \bar{A}_{\text{hist}} + A_{\text{confirmed}}\right)$$

### 2.3 Poisson 95% Confidence Bounds
Assuming Poisson arrival dynamics with mean $\lambda$:

$$\text{Lower Bound} = \max\left(0, \text{round}\left(\lambda - 1.96 \times \sqrt{\lambda}\right)\right)$$
$$\text{Upper Bound} = \text{round}\left(\lambda + 1.96 \times \sqrt{\lambda}\right)$$
