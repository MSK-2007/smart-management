# Twilio IVR Multi-Language Voice Integration

## 1. Overview

Smart Queue 2.0 provides an automated telephone self-service Interactive Voice Response (IVR) engine powered by Twilio Voice and Amazon Polly neural text-to-speech. Customers can call the branch hotline, choose their preferred language, and enter their token number via telephone DTMF keypad to hear real-time status and estimated wait times.

## 2. Multi-Language Support (English & Kannada)

> [!IMPORTANT]
> **Speech Synthesis Provider Verification:**
> Official provider documentation confirms that **Amazon Polly does not natively support Kannada (`kn-IN`)**.
> Therefore, Twilio's officially verified Google Cloud Text-to-Speech integration (`Google.kn-IN-Standard-A` / `Google.kn-IN-Wavenet-A`) is utilized for Kannada voice synthesis, while Amazon Polly (`Polly.Aditi`) is utilized for Indian English (`en-IN`). Prerecorded audio URLs can also be delivered via `<Play>` if uploaded.

| Language | Voice Model | Provider Engine | Language Tag | Spoken Example |
|---|---|---|---|---|
| **English** | `Polly.Aditi` | Amazon Polly | `en-IN` | *"Welcome to Smart Queue. For English, press 1."* |
| **Kannada (ಕನ್ನಡ)** | `Google.kn-IN-Standard-A` | Google TTS (Twilio) | `kn-IN` | *"ಸ್ಮಾರ್ಟ್ ಕ್ಯೂಗೆ ಸುಸ್ವಾಗತ. ಕನ್ನಡಕ್ಕಾಗಿ 2 ಒತ್ತಿರಿ."* |

## 3. Call Flow Architecture

```mermaid
sequenceDiagram
    participant Caller as Telephone Caller
    participant Twilio as Twilio Voice Gateway
    participant IVR as IVR Controller (/api/v1/integrations/ivr)
    participant Engine as WaitingTimePredictor

    Caller->>Twilio: Inbound voice call
    Twilio->>IVR: GET /voice
    IVR-->>Twilio: TwiML <Gather> Language Selection (Press 1 or 2)
    Caller->>Twilio: Presses '2' (Kannada)
    Twilio->>IVR: POST /gather-language (Digits=2)
    IVR-->>Twilio: TwiML <Gather> "ಟೋಕನ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ..."
    Caller->>Twilio: Enters token digits "101#"
    Twilio->>IVR: POST /gather-token (Digits=101)
    IVR->>Engine: Query ticket & calculate real wait time
    Engine-->>IVR: Position 2, 12 mins wait
    IVR-->>Twilio: TwiML <Say voice="Google.kn-IN-Standard-A" language="kn-IN">
    Twilio->>Caller: Spoken announcement in Kannada
```

## 4. Endpoints

- `ALL /api/v1/integrations/ivr/voice`: Entry call handler.
- `ALL /api/v1/integrations/ivr/gather-language`: Language selection processor.
- `ALL /api/v1/integrations/ivr/gather-token`: Token status look-up & speech renderer.
- `POST /api/v1/integrations/ivr/simulate`: JSON simulator for administrative web console.
