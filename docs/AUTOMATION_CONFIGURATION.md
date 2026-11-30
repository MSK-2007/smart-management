# Enterprise Automation & Background Sweeps

## 1. Overview

To prevent queue stalls and orphaned appointments, Smart Queue 2.0 implements idempotent background sweep engines capable of running on recurring schedules or triggered manually via the admin interface.

## 2. Implemented Sweeps

### 2.1 Appointment No-Show Sweep
- **Target:** Appointments with `status = 'CONFIRMED'` scheduled for today.
- **Rule:** If the appointment start time plus grace period (default: 15 minutes) has elapsed without customer check-in, the record is transitioned to `NO_SHOW`.
- **Idempotency:** Re-executing the sweep skips already transitioned records.

### 2.2 Counter Response Timeout Sweep
- **Target:** Queue tickets with `status = 'CALLED'`.
- **Rule:** If `called_at` was more than the configured timeout threshold (default: 10 minutes) ago and customer has not arrived at the desk, the ticket transitions to `NO_SHOW`.
- **Counter Freeing:** Automatically detaches the orphaned ticket from the active counter desk, setting `counters.current_ticket_id = null`.
- **Event Audit:** Emits an `AUTO_NO_SHOW_TIMEOUT` event into `queue_events`.

## 3. Automation Job Audit Logging
Every sweep execution is persisted in the `automation_jobs` table:
- `job_type`: Type of sweep executed (`NO_SHOW_SWEEP`, `QUEUE_TIMEOUT_SWEEP`).
- `items_processed`: Total candidate records inspected.
- `items_affected`: Number of state transitions performed.
- `execution_duration_ms`: Execution time in milliseconds.
- `status`: `SUCCESS` or `FAILED`.

## 4. API Endpoints

- `POST /api/v1/automation/sweep`: Executes an on-demand sweep for a given branch.
- `GET /api/v1/automation/history?branchId={id}`: Retrieves past execution logs and metrics.
