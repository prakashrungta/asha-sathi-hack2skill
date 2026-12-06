# ASHA Saathi — Detailed System Architecture

> [!NOTE]
> Reflects the live **Google Cloud Run** deployment (`asia-south1`, single-port container) powered by **Vertex AI Gemini Live (`gemini-live-2.5-flash-native-audio`)** via **IAM ADC**, **Next.js 15 PWA**, and **SQLite (`node:sqlite`)**.

---

## 1. End-to-End System & Cloud Run Architecture

```mermaid
flowchart TB
  subgraph Client["Client Browsers (Android PWA & Desktop)"]
    ASHA["/asha — ASHA Mobile PWA (AshaMobileVoice.tsx)"]
    ANM["/anm — ANM Approval Dashboard (AnmApprovalDashboard.tsx)"]
    SPLIT["/split — Unified Split Demo Console (UnifiedSplitDemoShell.tsx)"]
    AUDIO["audioClient.ts + pcm-processor.js (16kHz Int16 In / 24kHz PCM Out)"]
    IDB["offlineQueue.ts (IndexedDB store: pending_sync)"]

    ASHA <--> AUDIO
    ASHA <--> IDB
    SPLIT --> ASHA
    SPLIT --> ANM
  end

  subgraph CloudRun["Google Cloud Run Container (asia-south1, Port 8080, --session-affinity, --min-instances 1)"]
    subgraph Gateway["Node.js TypeScript Gateway (apps/gateway/dist/server.js :8080)"]
      WSV["/ws/voice WebSocket Handler"]
      WSD["/ws/dashboard WebSocket Broadcaster"]
      REST["REST API Router (/api/due-list, /api/anm/queue, /api/diary, /api/registry, /api/reports/monthly, /api/reminders/mock)"]
      PROXY["HTTP Upstream Proxy (NEXT_INTERNAL_URL)"]
      SESSION["GeminiLiveSession (geminiLiveSession.ts)"]
      TOOLS["7 Deterministic Tools (tools.ts)"]
      RULES["Danger-Sign & Name Rules (workflowRules.ts)"]

      WSV <--> SESSION
      SESSION <--> TOOLS
      TOOLS --> RULES
      TOOLS --> WSD
      REST --> TOOLS
    end

    NEXT["Next.js 15 App Router (:3000 internal, 127.0.0.1)"]
    DB[("SQLite Database via node:sqlite (/tmp/asha_saathi.db)")]

    PROXY <-->|"HTTP SSR & Static Assets"| NEXT
    TOOLS <-->|"ACID Transactions"| DB
    REST <--> DB
  end

  subgraph GCP["Google Cloud Platform (Project: asha-saathi-hack2skill)"]
    IAM["Service Account ADC (299520707643-compute, roles/aiplatform.user)"]
    VERTEX["Vertex AI Live API (us-central1, BidiGenerateContent, gemini-live-2.5-flash-native-audio)"]
  end

  AUDIO <-->|"wss://.../ws/voice (16kHz PCM + JSON / 24kHz PCM + AUDIO_STOP)"| WSV
  ANM <-->|"wss://.../ws/dashboard (Live Deltas)"| WSD
  ASHA -->|"HTTPS :8080 (/, /asha, /anm, /split, /_next/*)"| PROXY
  ANM -->|"HTTPS /api/*"| REST
  SESSION <-->|"OAuth2 Bearer via ADC"| IAM
  SESSION <-->|"Bidirectional Audio, Transcriptions & Tool Calls"| VERTEX
```

---

## 2. Real-Time Voice, Disambiguation & Barge-In Sequence

```mermaid
sequenceDiagram
  autonumber
  actor Worker as ASHA Worker (Phone PWA)
  participant Audio as AudioWorklet / AudioClient
  participant GW as Gateway (/ws/voice + GeminiLiveSession)
  participant Gemini as Vertex AI Gemini Live
  participant DB as Tools & SQLite (ACID)
  participant ANM as ANM Dashboard (/ws/dashboard)

  Worker->>Audio: Tap Mic & speak Hindi/Hinglish visit
  Audio->>GW: Binary 16kHz Int16 PCM chunks
  GW->>Gemini: sendRealtimeInput(audio: pcm;rate=16000)
  Gemini-->>GW: inputTranscription + toolCall: find_household("Sunita")
  GW->>DB: find_household() -> 2 matches (Ward 2 & Ward 4)
  GW-->>Worker: DISAMBIGUATION_REQUIRED (Ward 2 vs Ward 4 chips)
  GW-->>ANM: ACTION_LOG_APPEND
  Gemini-->>GW: 24kHz PCM audio + outputTranscription (clarifying question)
  GW-->>Audio: Stream 24kHz PCM playback

  Worker->>GW: Reply "Ward 2" or tap Sunita Devi chip
  GW->>DB: draft_visit(HH-01, Rahul, Penta-2, symptoms=[bukhar])
  Note over DB: workflowRules.checkDangerSigns() sets warning_flag = 1
  GW-->>Worker: DRAFT_UPDATE (Penta-2, ANM Lock warning)
  Gemini-->>GW: Read-back audio ("Kya main yeh save kar doon?")

  Worker->>Audio: Cut in mid-sentence: "Nahi, Penta-3!"
  Gemini-->>GW: serverContent.interrupted = true
  GW-->>Audio: AUDIO_STOP -> flushPlayback() (<100ms)
  Gemini-->>GW: toolCall: draft_visit(existing draft_id, Penta-3)
  GW->>DB: Overwrite vaccine Penta-2 -> Penta-3 (no duplicate draft)
  GW-->>Worker: DRAFT_UPDATE (previous_vaccine: Penta-2 -> Penta-3)

  Worker->>GW: Confirm: "Haan, save kar do" (or tap Confirm)
  GW->>DB: confirm_and_commit(spoken_confirmation=true)
  Note over DB: Single transaction updates visit_drafts, asha_diary, programme_registry, due_list & anm_approvals
  GW-->>Worker: COMMIT_SUCCESS
  GW-->>ANM: ANM_QUEUE_UPDATE + DUE_LIST_UPDATE + REGISTRY_UPDATE + ACTION_LOG_APPEND
```

---

## 3. Relational Data Model & Undo Snapshot Flow

```mermaid
erDiagram
  households ||--o{ visit_drafts : "references"
  households ||--o{ asha_diary : "logs"
  households ||--o{ programme_registry : "tracks"
  households ||--o{ due_list : "prioritizes"
  visit_drafts ||--o{ asha_diary : "commits to"
  visit_drafts ||--o{ programme_registry : "commits to"

  households {
    TEXT id PK
    TEXT mother_name
    TEXT husband_name
    TEXT ward
    TEXT child_name
    INTEGER child_age_months
    TEXT vaccines_completed_json
  }
  visit_drafts {
    TEXT draft_id PK
    TEXT session_id
    TEXT household_id FK
    TEXT child_name
    TEXT vaccine
    TEXT follow_up_date
    TEXT symptoms_json
    INTEGER warning_flag
    TEXT status
  }
  asha_diary {
    INTEGER id PK
    TEXT draft_id FK
    TEXT household_id FK
    TEXT summary_text
    INTEGER is_reverted
  }
  programme_registry {
    INTEGER id PK
    TEXT draft_id FK
    TEXT household_id FK
    TEXT child_name
    TEXT vaccine
    TEXT status
    INTEGER is_reverted
  }
  due_list {
    TEXT id PK
    TEXT household_id FK
    TEXT child_name
    TEXT vaccine
    TEXT priority_tag
    TEXT status
    TEXT prev_state_json
  }
  anm_approvals {
    TEXT id PK
    TEXT draft_id
    TEXT category
    TEXT household_id
    TEXT summary
    TEXT severity
    TEXT status
  }
  action_log {
    INTEGER id PK
    TEXT session_id
    TEXT timestamp
    TEXT event_type
    TEXT message
    REAL latency_ms
  }
```

---

## 4. Code-to-Architecture Mapping

| Layer | Responsibility | Source File |
| :--- | :--- | :--- |
| **Voice PWA** | Mic capture, waveform, transcript, disambiguation, draft card, offline toggle, undo | [`AshaMobileVoice.tsx`](../apps/web/components/AshaMobileVoice.tsx) |
| **Audio Engine** | 16kHz Int16 `AudioWorklet` capture + 24kHz PCM playback + `<100ms` flush | [`audioClient.ts`](../apps/web/lib/audioClient.ts), [`pcm-processor.js`](../apps/web/public/pcm-processor.js) |
| **Offline Queue** | IndexedDB `pending_sync` persistence & automatic replay on reconnect | [`offlineQueue.ts`](../apps/web/lib/offlineQueue.ts) |
| **ANM Portal & Split View** | Approval queue triage, due list filter, live telemetry log, registry/report tabs | [`AnmApprovalDashboard.tsx`](../apps/web/components/AnmApprovalDashboard.tsx), [`UnifiedSplitDemoShell.tsx`](../apps/web/components/UnifiedSplitDemoShell.tsx) |
| **Gateway & Proxy** | Single-port HTTP + `/ws/voice` + `/ws/dashboard` + REST API + Next.js proxy | [`server.ts`](../apps/gateway/src/server.ts) |
| **Gemini Live Session** | Vertex AI ADC connection, barge-in `AUDIO_STOP`, tool dispatch, deterministic fallback | [`geminiLiveSession.ts`](../apps/gateway/src/geminiLiveSession.ts) |
| **Safety & DB Engine** | 7 deterministic tools, danger-sign scanner, ACID commit/undo, SQLite schema/seed | [`tools.ts`](../apps/gateway/src/tools.ts), [`workflowRules.ts`](../apps/gateway/src/workflowRules.ts), [`db.ts`](../apps/gateway/src/db.ts) |
| **Container Runtime** | Multi-stage Node 22 Alpine build exposing unified Cloud Run port `8080` | [`Dockerfile`](../Dockerfile) |
