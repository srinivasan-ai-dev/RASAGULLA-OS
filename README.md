# RASAGULLA — Voice-First Mobile AI OS

**Track:** *Everyday Access for All* (Build for Bharat — Round 2 Prototype)  
**Team:** Akatsuki | **Builder:** Srinivasan V

> **An everyday voice-first Agentic Mobile AI OS that turns multi-menu smartphone apps into one intuitive voice experience — running 100% locally in English with zero API keys in Offline Mode, and unlocking 10 Indian languages, Gmail email drafting, long AI WhatsApp messages, Live News, and AI Q&A in Online Mode with your Sarvam AI, Groq, OpenAI, or Wispr Flow key.**

---

## 1. Quick Start (Zero-Key Single-Command Launch)

No `.env` file, no mandatory login, and **no secret API keys** are required.

```bash
docker compose up --build
```

Open **`http://localhost:3000`** in Chrome, Edge, or Brave (desktop renders a mobile AI OS frame; mobile renders full screen).

- **Port `3000`:** React + Vite + Tailwind Mobile AI OS UI (proxying `/api/*` to the Express backend).
- **Port `4000`:** Express + TypeScript Agentic Orchestrator + Pre-cached ONNX & Whisper engines.
- **PostgreSQL 16:** Containerized `Contact`, `Transaction`, `Reminder`, and `ExecutionLog` storage (seeds 4 realistic starter contacts cleanly, with **zero fake transactions or balances**).

---

## 2. Two True Operating Modes (*Everyday Access for All*)

### Offline Mode (*Works Without Internet — Default Zero-Key Boot*)
- **Zero API keys required:** Powered out of the box by pre-cached quantized ONNX models inside the backend Docker container:
  - **`Xenova/whisper-base` (`q8`)**: 16 kHz mono PCM voice capture with RMS voice-activity detection, DC-offset removal, and up to `22x` adaptive gain normalization (plus Web Speech API in Chrome/Edge).
  - **`Xenova/paraphrase-multilingual-MiniLM-L12-v2` (`q8`)** + custom Indian phonetic matcher (`phoneticKey` + Levenshtein/prefix matching at `>= 0.68`) so noisy transcriptions like *"Surenthere"* match saved contacts (*"Surenthar"*) without repetitive loops.
- **Core Phone Actions (English Only):**
  - **Phone Calls (`MAKE_CALL`):** Launches `tel:` dialer link.
  - **Quick WhatsApp (`SEND_WHATSAPP`):** Launches pre-filled `https://wa.me/` chat.
  - **UPI Payments & Bank Balance (`SEND_PAYMENT`, `CHECK_BALANCE`):** Launches `upi://pay` pre-filled with contact/phone & ₹ amount, or opens Google Pay balance check.
  - **Reminders & Calendar (`CREATE_REMINDER`, `GET_DAILY_SUMMARY`):** Saves reminders to PostgreSQL and generates downloadable `.ics` calendar invites.
  - **YouTube (`PLAY_YOUTUBE`) & Simplified Contacts (`ADD_CONTACT`):** Plays spoken YouTube queries and manages `+91` contacts in 3 simple fields.

### Online Mode (*Unlocked by Your API Key in the UI or `.env`*)
Paste an optional API key directly inside the **Online Mode** unlock modal in the UI (stored strictly in your browser `localStorage`) **or** set it via environment variables (see `.env.example`):
- **Supported Providers:** **Sarvam AI (`saaras:v4` + `sarvam-105b-conversations`)**, **Groq (`whisper-large-v3-turbo` + `llama-3.3-70b-versatile`)**, **OpenAI (`whisper-1` + `gpt-4o-mini`)**, or **Wispr Flow STT**.
- **Online Unlocks:**
  - **Gmail Email Composer (`SEND_EMAIL`):** Dictate a short request (*"Write an email to lead@company.com about tomorrow's release"*) and AI drafts a complete Subject + multi-paragraph body, asks confirmation, and opens Gmail compose ready to send.
  - **Long AI WhatsApp Drafting:** Expands casual voice notes into thoughtful, multi-sentence WhatsApp messages before opening WhatsApp.
  - **10 Indian Languages (`en-IN`, `hi-IN`, `ta-IN`, `te-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `bn-IN`, `gu-IN`, `pa-IN`)** including Hinglish/Tanglish code-mixed speech (`codemix`).
  - **Everyday AI Chat (`ONLINE_CHAT`) & Live India News (`GET_NEWS`):** Instant Q&A plus real Google News India RSS headlines summarized aloud.

---

## 3. The 5-Stage Safety State Machine

Every voice or typed request progresses through visible, trustworthy stages rather than blind chatbot execution:

1. **Voice Capture:** Browser Speech API or 16 kHz PCM Whisper/Cloud capture.
2. **AI Understand & Slot Extraction:** Intent classification + entity & phonetic contact matching.
3. **Multi-Turn Slot Clarification (`NEEDS_INFO`):** Asks targeted follow-ups aloud (and surfaces 1-tap contact pills) when any detail is missing.
4. **Mandatory Confirmation Gate (`AWAITING_CONFIRMATION`):** Pauses before every consequential action (**UPI, Balance, Calls, WhatsApp, Gmail, Reminders, Contacts, YouTube**), reads exact details aloud, and waits for spoken **"Yes"** / **"Cancel"**.
5. **Verified Execution & PostgreSQL Audit (`VERIFIED`):** Executes real OS deep links/DB writes atomically and logs verification trails in `ExecutionLog`.

---

## 4. Environment Variables (`.env.example`)

All keys are **optional**. Without a `.env` file, the app boots cleanly in **Offline Mode** and displays `"Key Not Set"` in the status drawer.

- `SARVAM_API_KEY` — Optional Sarvam AI key (`saaras:v4` STT + `sarvam-105b-conversations`)
- `GROQ_API_KEY` — Optional Groq Cloud key (`whisper-large-v3-turbo` + `llama-3.3-70b-versatile`)
- `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` — Optional OpenAI-compatible LLM/STT endpoint
- `LLAMA_CPP_URL` — Optional local `llama.cpp` / Ollama server URL
- `WISPR_FLOW_API_KEY` / `WISPR_FLOW_API_URL` — Optional Wispr Flow STT credentials

---

## 5. Architecture & Cost Resilience

```text
Browser UI (:3000) ──► /api proxy ──► Express + TS (:4000) ──► PostgreSQL 16 (Prisma)
   │ Web Speech / PCM                    ├─ Offline: Xenova/whisper-base + MiniLM-L12-v2 (0 cost)
   │ SpeechSynthesis TTS                 └─ Online:  Sarvam AI / Groq / OpenAI / Wispr + Live RSS
```

- **Zero Single-Point Cost Failure:** Baseline everyday voice actions run locally on pre-cached quantized ONNX models (`$0` marginal API cost). If any cloud provider rate-limits or goes offline, RASAGULLA immediately switches back cleanly to Offline Mode without crashing.
- **Round 3 Native Android Plan:** Port this exact 5-stage confirmation state machine into a **Kotlin / React Native Android Home Launcher** with Android **`AccessibilityService`** (direct cross-app automation inside GPay, WhatsApp, Dialer, and YouTube), on-device **`sherpa-onnx` / `whisper.cpp`** + **Cactus Needle 3 (8–29 MB)** edge tool-calling, native **`TextToSpeech`**, and biometric UPI confirmation.
