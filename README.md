# Namma Evidence (நம்ம ஆதாரம்)

A Tamil-first, pseudonymous, victim-side assistant for people facing online harassment, threats, fake profiles, and blackmail. A victim describes the incident in Tamil, Tanglish, or English, preserves tamper-evident encrypted evidence, builds an organised timeline, and generates a bilingual complaint draft, a Section 63 (BSA 2023) Part A draft, and next-step guidance.

> **Disclaimer:** Namma Evidence is a support tool, not legal advice. It does not replace police or lawyers, never claims legal admissibility, and does not integrate with or auto-submit to any government system. AI screening results are automated signals only, not proof of a crime.

---

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, React Router, `lucide-react`, `@fontsource/space-grotesk`, `@fontsource/inter`, `@fontsource/noto-sans-tamil`
- **Backend:** Node.js + Express REST API + built-in SQLite (`node:sqlite` with 9 tables: `cases`, `access_keys`, `incidents`, `ai_indicators`, `evidence`, `case_events`, `audit_log`, `legal_documents`, `consent_records`)
  - *(Note: Spring Boot + MySQL was not runnable in the build environment without Maven/MySQL, so the Node/Express + SQLite backend implements the full REST API.)*
- **Security:** Pseudonymous Case ID + bcrypt passphrases & one-time recovery codes, JWT session tokens, 5-attempt lockout, client + server SHA-256 verification, AES-256-GCM encryption at rest with HKDF per-file keys, magic-byte file-type sniffing, hash-chained audit log, Helmet CSP (`frame-ancestors 'none'`), and rate limiting.

---

## Quick Start (Local Development)

### 1. Configure environment
Copy `.env.example` to `backend/.env` (optional for local dev; safe dev defaults are provided when `NODE_ENV !== 'production'`):

```bash
cp .env.example backend/.env
```

### 2. Start Backend (Port 4000)
```bash
cd backend
npm install
npm start
```

### 3. Start Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## One-Command Run (Docker Compose)

```bash
docker compose up --build
```

Then open `http://localhost:5173`. Persistent SQLite DB and encrypted vault files are stored in the `namma_data` Docker volume.

---

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | Backend HTTP port |
| `NODE_ENV` | `development` | Set `production` in deployment (enforces explicit secrets) |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin(s), comma-separated |
| `JWT_SECRET` | Dev fallback | Secret for signing case JWTs (min 16 chars; required in prod) |
| `VAULT_MASTER_KEY` | Dev fallback | 64-char hex master key for HKDF + AES-256-GCM vault encryption |
| `DB_PATH` | `./data/namma_evidence.db` | SQLite database file path |
| `VAULT_DIR` | `./data/vault` | Directory for encrypted `.enc` evidence blobs |
| `AI_PROVIDER` | `lexicon` | `lexicon` or `huggingface_http` |
| `ML_SERVICE_URL` | *(empty)* | URL of optional Python Hugging Face screening microservice |
| `ML_SERVICE_API_KEY` | *(empty)* | Optional Bearer token for ML microservice |
| `LLM_PROVIDER` | `template` | `template` or `openai_compatible` |
| `LLM_API_URL` | *(empty)* | Optional OpenAI-compatible chat completions URL for complaint polishing |
| `LLM_API_KEY` | *(empty)* | API key for optional LLM hook |
| `LLM_MODEL` | *(empty)* | Model name for optional LLM hook |

---

## Swapping in a Python Hugging Face ML Model

1. Start a Python FastAPI/Flask service that accepts `POST /analyze` with JSON `{"text": "..."}` and returns:
   ```json
   {
     "provider": "huggingface-tamil-roberta",
     "detectedLanguage": "tanglish",
     "indicators": [
       {
         "category": "blackmail",
         "confidence": "High",
         "score": 0.91,
         "triggers": [{ "phrase": "panam anuppu", "start": 12, "end": 24 }],
         "explanation": "Model explanation"
       }
     ],
     "extractedEntities": { "urls": [], "usernames": [], "dates": [], "upiIds": [] }
   }
   ```
2. Set `AI_PROVIDER=huggingface_http` and `ML_SERVICE_URL=http://localhost:8000/analyze`.
3. If the ML service is unreachable or times out (`ML_SERVICE_TIMEOUT_MS`), Namma Evidence automatically falls back to the built-in Tamil/Tanglish lexicon so victims are never blocked.

---

## Running Tests

### Backend Jest Tests (API, Auth/Lockout, Hash Mismatch, AES-GCM Tamper Detection, Audit Chain, PDFs)
```bash
cd backend
npm test
```

### Frontend Jest Tests (i18n Tamil/English Toggle, Quick Exit, Case Creation, Web Crypto SHA-256)
```bash
cd frontend
npm test
```

---

## Known Limitations

- **Voice Input (`ta-IN`)**: Relies on the browser's Web Speech API (`SpeechRecognition`), which is supported in Chrome/Edge and some mobile browsers, and displays a clear fallback message in unsupported browsers (e.g., Firefox/headless tests).
- **PDF Complex Script Shaping**: `pdfkit` embeds `NotoSansTamil-Regular.ttf` and `NotoSans-Regular.ttf` directly into generated PDFs. Complex vowel-sign ligatures in PDFKit may vary slightly compared to a full HarfBuzz browser print layout; victims can also use the print-friendly Timeline view (`window.print()`).
- **In-Process Rate Limiter**: Uses `express-rate-limit` memory store (suited for single-instance deployment; swap in a Redis store for multi-replica clusters).
- **No Legal Admissibility Guarantee**: Section 63 Part A PDFs are marked as drafts requiring party signature, lawyer review, and an expert-completed Part B where applicable.
