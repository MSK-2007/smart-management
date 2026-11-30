# WhatsApp Cloud API Integration & Simulator

## 1. Overview

Smart Queue 2.0 integrates with Meta's official WhatsApp Cloud API (Graph API v20.0). By default, the system runs in **Safe Simulator Mode**, allowing full end-to-end development, UI testing, and webhook simulation without requiring external credentials or sending billable messages.

## 2. Supported Pre-Approved Templates

| Template Name | Trigger Event | Dynamic Parameters |
|---|---|---|
| `booking_confirmation` | Appointment scheduled | Customer name, branch, appointment time |
| `token_generated` | Queue ticket issued | Customer name, ticket number, branch, position, wait time |
| `queue_position_update` | Customer approaches top of line | Customer name, ticket number, position, wait time |
| `your_turn_alert` | Ticket called to counter | Customer name, ticket number, assigned counter name |
| `appointment_reminder` | Upcoming appointment | Customer name, branch, scheduled time |
| `service_completed` | Ticket status completed | Customer name, ticket number, branch |

## 3. Safe Simulator vs Live Mode

```mermaid
flowchart TD
    Req[Outbound Notification Request] --> ConsentCheck{Customer Opt-in?}
    ConsentCheck -- No --> Abort[Skip Send & Log Opt-out]
    ConsentCheck -- Yes --> ConfigCheck{Live Keys Configured & Sandbox Off?}
    ConfigCheck -- No --> SimEngine[Safe WhatsApp Simulator]
    SimEngine --> MockId[Generate 'sim_wamid_...' ID]
    MockId --> DBLog[Write to notifications & notification_logs]
    ConfigCheck -- Yes --> MetaAPI[POST graph.facebook.com/v20.0/messages]
    MetaAPI --> DBLog
```

## 4. Webhook Endpoints

- `GET /api/v1/integrations/whatsapp/webhook`: Meta Webhook Verification (`hub.challenge`).
- `POST /api/v1/integrations/whatsapp/webhook`: Delivery status callbacks (`sent`, `delivered`, `read`, `failed`).
- `POST /api/v1/integrations/whatsapp/simulate`: Interactive simulator test endpoint.
