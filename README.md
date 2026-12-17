# Sentinel-Mem: Autonomous Incident Response & Post-Mortem Agent

> **An AI Incident Commander that learns from every production outage, stack trace, and human resolution over time using Vectorize Hindsight persistent memory and Groq fast LLM inference.**

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js Incident Commander Console"] -->|POST /api/triage| API["FastAPI Backend"]
    UI -->|POST /api/resolve| API
    UI -->|POST /api/seed & /api/reset-demo| API

    API -->|"1. recall() TEMPR Search"| HS["Vectorize Hindsight (prod-incident-memory)"]
    API -->|"2. reflect() Pattern Synthesis"| HS
    API -->|"3. retain() Post-Mortem Storage"| HS

    HS -->|"Recalled Memories + Reflection"| API
    API -->|"Context-Aware Prompt"| GROQ["Groq Inference (openai/gpt-oss-120b -> qwen/qwen3-32b)"]
    GROQ -->|"Structured JSON Diagnosis & Runbook"| API
    API -->|"Diagnosis + Live Brain Telemetry"| UI
```

---

## How Hindsight Memory Powers Sentinel-Mem

Traditional incident bots are stateless: every outage starts from zero, repeating generic troubleshooting steps while real root causes, failed runbooks, and hidden service dependencies remain buried in Slack threads. **Sentinel-Mem** solves this using all three **Vectorize Hindsight** memory primitives on memory bank `prod-incident-memory`:

1. **`recall()` — TEMPR Multi-Strategy Retrieval:**
   When a new alert arrives (`POST /api/triage`), Sentinel-Mem queries Hindsight using **TEMPR** (Semantic + BM25 Keyword + Entity Graph + Temporal search). Even if a new alert only mentions `checkout-service` and `504 Gateway Timeout`, Hindsight retrieves related memories across services, error codes, and timestamps—along with relevance scores, memory categories (`experience`, `world`, `observation`), and extracted entities.
2. **`reflect()` — Cross-Incident Pattern Synthesis:**
   Before calling the LLM, Sentinel-Mem invokes `hindsight.reflect()` to reason across retrieved memories—synthesizing recurring root causes, hidden upstream dependencies (e.g., `checkout-service` → `postgres-primary` → `analytics-worker`), and previously failed attempts.
3. **`retain()` — Continuous Post-Mortem Learning:**
   When an engineer resolves an outage (`POST /api/resolve`), Sentinel-Mem formats a structured post-mortem (`symptom`, `root_cause`, `winning_fix`, `failed_attempts`, `service_name`, `timestamp`) and calls `hindsight.retain()`. The very next incident—even on a different downstream service—immediately benefits.

---

## Quick Start

### 1. Configure Environment Variables
All secrets and endpoints live only in `.env` / `.env.local` (git-ignored):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Backend (`backend/.env`, loaded via `pydantic-settings` in `backend/config.py`):
- `HINDSIGHT_API_KEY`: Vectorize Hindsight API key (confidential)
- `HINDSIGHT_BASE_URL`: `https://api.hindsight.vectorize.io` (or `http://localhost:8888` for local Docker)
- `HINDSIGHT_BANK_ID`: `prod-incident-memory`
- `GROQ_API_KEY`: Groq API key from `https://console.groq.com` (confidential)
- `GROQ_BASE_URL`: `https://api.groq.com/openai/v1`
- `PRIMARY_MODEL`: `openai/gpt-oss-120b`
- `FALLBACK_MODEL`: `qwen/qwen3-32b`
- `BACKEND_PORT`: `8000`
- `ALLOWED_ORIGINS`: `http://localhost:3000`

Frontend (`frontend/.env.local`):
- `NEXT_PUBLIC_API_BASE_URL`: `http://localhost:8000`

### 2. Run Hindsight (Cloud or Local Docker)
Use Hindsight Cloud with `HINDSIGHT_BASE_URL=https://api.hindsight.vectorize.io`, or run locally:
```bash
docker run -d --name hindsight -p 8888:8888 ghcr.io/vectorize-io/hindsight:latest
```
Then set `HINDSIGHT_BASE_URL=http://localhost:8888` in `backend/.env`.

### 3. Start the FastAPI Backend
**Windows PowerShell** (exact commands):
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```
Or with an activated venv:
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn main:app --reload --port 8000
```

### 4. Start the Next.js Frontend
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:3000** in your browser. Backend health: **http://localhost:8000/api/health**

---

## Built-In Demo Presets

- **Step 1: Novel DB Connection Outage**
  - Service: `postgres-primary`
  - Alert Title: `FATAL: remaining connection slots reserved`
  - Error Log: `2026-12-16 14:22:09 UTC [4821] FATAL: remaining connection slots are reserved for non-replication superuser connections | Active connections: 100/100 | Top client: 10.24.18.92 (idle in transaction: 14m)`
- **Step 2: Cascading Checkout 504 Timeout**
  - Service: `checkout-service`
  - Alert Title: `504 Gateway Timeout on POST /api/v1/orders`
  - Error Log: `upstream request timeout after 30000ms at OrderRepository.createOrder (order.repo.ts:142) -> upstream: pg-pool-writer:5432 -> Error: timeout exceeded when trying to connect`
- **Historical Match: Redis Latency Spike on Catalog** (seeded memory recall test)

## 60-Second Hackathon Demo Flow

1. Click **Fresh Demo Bank** in the top bar for a clean isolated memory bank.
2. Select **Step 1: Novel DB Connection Outage** from **Load Demo Scenario** and click **Run Incident Triage**.
   - *Result:* With no prior memory of `analytics-worker`, the agent gives generic Postgres connection tuning advice.
3. Scroll to **Resolve & Teach Hindsight** (pre-filled with the `analytics-worker` cron root cause & fix) and click **Commit Post-Mortem to Hindsight**.
   - *Result:* Watch the `RETAIN` event appear in **Live Memory Operations Log**.
4. Select **Step 2: Cascading Checkout 504 Timeout** and click **Run Incident Triage**.
   - *Result:* Even though the alert only mentions `checkout-service` and `504 Gateway Timeout` (zero mention of Postgres or analytics), Hindsight `recall()` + `reflect()` connects `checkout-service` → `postgres-primary` → `analytics-worker`, and Sentinel-Mem flags the `analytics-worker` cron job and warns against restarting Postgres.
5. Toggle **Hindsight Memory** ON / OFF in the header and re-run Step 2 to show **Before vs. After** side-by-side.

---

## Hackathon Submission Checklist

- [ ] Install and use **Band AI Desktop** (`https://www.band.ai`) as required by the hackathon stack.
- [ ] Push the complete GitHub repository (no `.env` secrets committed).
- [ ] Record a live demo video showing Step 1 → Commit Post-Mortem → Step 2 recall/reflect cycle and the Memory ON/OFF comparison.
- [ ] Submit a written explanation of how Hindsight persistent memory is used (use the **How Hindsight Memory Powers Sentinel-Mem** section above as the base).
- [ ] Publish an Article and Social Media post per the hackathon Content Guide (every team member).
- [ ] Ensure `HINDSIGHT_API_KEY` (with promo code `MEMHACK1218` redeemed in billing) and `GROQ_API_KEY` are set locally in `backend/.env` before starting Uvicorn.
