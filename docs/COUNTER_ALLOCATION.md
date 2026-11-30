# Smart Counter Allocation & Workload Balancing

## 1. Principles of Smart Counter Allocation

The Counter Allocation Engine monitors queue backlogs and counter activity across branches and departments in real-time. In enterprise environments, automatic desk reconfiguration can disrupt on-duty staff. Consequently, the engine functions strictly on an **Advisory Recommendation** model.

## 2. Recommendation Workflow

```mermaid
sequenceDiagram
    participant Engine as Counter Allocation Engine
    participant DB as Supabase PostgreSQL
    participant Admin as Branch Admin / Manager
    participant Desk as Physical Counter Desk

    Engine->>DB: Query waiting queue depth & active counters
    Note over Engine: Check threshold: Ratio > 8 customers / desk
    Engine->>DB: Insert recommendation (status: 'PENDING')
    Admin->>DB: View recommendation on Intelligence Dashboard
    alt Approved by Admin
        Admin->>DB: Approve recommendation (status: 'APPROVED')
        DB->>Desk: Set counter status to 'AVAILABLE' / reassign service
        DB->>DB: Log admin approval event in audit_logs
    else Dismissed by Admin
        Admin->>DB: Dismiss recommendation (status: 'DISMISSED')
    end
```

## 3. Decision Matrix

| Condition | Recommended Action | Threshold |
|---|---|---|
| Queue-to-active-counter ratio $> 8$ and offline counters available | `OPEN_COUNTER` | Backlog $> 8$ customers/counter |
| Cross-department imbalance (Dept A backlog $> 15$, Dept B idle) | `REASSIGN_SERVICE` | Dept delta $> 10$ tickets |
| Active counters $> 3$ with zero waiting queue for $> 30$ mins | `CLOSE_COUNTER` | Idle capacity $> 60\%$ |

## 4. API Endpoints

- `GET /api/v1/intelligence/recommendations?branchId={id}`: List all pending and historical recommendations.
- `PATCH /api/v1/intelligence/recommendations/:id`: Approve or dismiss a recommendation.
