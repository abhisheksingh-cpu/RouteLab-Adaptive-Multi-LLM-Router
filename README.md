# RouteLab — Adaptive Multi-LLM Query Routing System

A runnable implementation of the uploaded mini-project proposal. It demonstrates a two-stage pipeline: a lightweight intent classifier chooses a direct path or adaptive evidence gathering, then an empirical router selects a configured LLM provider. Every run emits a trace. A bounded retry guard and semantic cache are included.

## Product workspace

The upgraded frontend is organized into six areas:

- **Overview:** live API/provider/cache status plus metrics calculated from the browser's retained request history.
- **Playground:** run queries, choose automatic or forced provider routing, toggle evidence tools, bypass cache, copy answers and inspect trace/evidence.
- **Request history:** search, reopen, clear and export locally retained requests as CSV.
- **Evaluation centre:** instructions for the repository's benchmark harness and a research-integrity checklist. The UI deliberately labels seed scores as illustrative.
- **Providers:** displays which providers the backend reports as configured and gives safe server-side credential guidance.
- **Settings:** runtime endpoint, application health, provider list and local storage/cache information.

Request history is stored in the current browser only. It is not a multi-user audit log. API keys are never entered into the frontend; configure them in `backend/.env` locally or the hosting platform's secret environment settings.

## What is implemented

- **Stage 1 classifier:** fast deterministic intent classification for factual, structured, reasoning, code, creative and general queries. It decides whether decomposition is needed and selects evidence-agent types.
- **Adaptive planner:** invokes only the agents selected by Stage 1; it does not fan out to every agent for every request.
- **Evidence agents:** Tavily web retrieval (optional API key), a read-only SQLite SQL agent, and a research connector placeholder that explicitly reports when no corpus is connected.
- **Synthesizer context:** passes structured evidence, confidence and source metadata to the final model.
- **Stage 2 router:** chooses among configured OpenAI, Gemini, Claude, Groq and local mock providers using category scores plus cost/latency priors.
- **Critique/retry guard:** bounded provider retry and fallback to local mock. The current critique is a lightweight token-overlap/output heuristic with one bounded retry, not a second LLM judge.
- **Semantic cache:** dependency-free hashed-token cosine similarity with TTL. This is a prototype semantic cache; swap in a versioned embedding model and FAISS/Redis for a research-grade deployment.
- **Product workspace:** responsive React + TypeScript interface with Overview, Playground, Request History, Evaluation Centre, Providers and Settings.
- **Playground controls:** automatic routing or forced configured provider, evidence-tool toggle, cache bypass, prompt examples, answer copy, response metrics and trace inspection.
- **Request history:** last 40 requests are retained in browser local storage and can be searched, reopened and exported as CSV. This is browser-local history, not shared server-side persistence.
- **Operational status:** dashboard reads `/health` and `/api/metrics`; provider availability and cache entry counts are live backend values.
- **Evaluation centre:** documents the included benchmark scripts and a defensible comparison protocol; it does not fabricate benchmark scores.
- **Evaluation harness:** sample labelled query set and a runner that records results. Human/rubric grading is required for quality claims.


## Deploy publicly on Render

This repository includes a `render.yaml` Blueprint for a public API and static dashboard. From a GitHub repository containing this project:

1. Push the project to GitHub.
2. In Render, choose **New → Blueprint**, connect that repository, and apply the Blueprint.
3. Render creates `routelab-api` and `routelab-ui`. The demo runs in mock mode by default, so visitors do not need provider API keys.
4. After deployment, verify `https://routelab-api.onrender.com/health` and open `https://routelab-ui.onrender.com`. The API docs are at `https://routelab-api.onrender.com/docs`.

The Blueprint uses Render's free instances where available. Free web services may sleep after inactivity, so the first request can take longer while the service wakes. If Render assigns different service domains, update `VITE_API_URL` on the static site and `CORS_ORIGINS` on the API to match, then redeploy. Add provider credentials only through Render's environment-variable settings; never commit `.env`.

## Requirements

- Python 3.11+
- Node.js 20+
- Optional provider credentials: OpenAI, Gemini, Anthropic, Groq. Optional Tavily key for live web retrieval.
- No credentials are required for local mock mode.

## Run locally (Windows PowerShell or terminal)

### 1. Backend

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env and add the API keys you have. Leave all keys blank for mock mode.
uvicorn app.main:app --reload --port 8000
```

Backend health: http://localhost:8000/health  
Interactive API docs: http://localhost:8000/docs

### 2. Frontend (second terminal)

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The dashboard reads the backend from `VITE_API_URL` (defaults to `http://localhost:8000`).

### 3. Optional demo SQL database

```powershell
cd backend
py scripts/init_demo_db.py
```

The SQL agent only executes a single `SELECT`/`WITH` statement in an explicit fenced SQL block, using a read-only SQLite connection. It rejects mutation keywords and multiple statements. Natural-language-to-SQL generation is deliberately not auto-executed in this version.

## API

`POST /api/query`

```json
{
  "query": "Explain database indexing and compare B-tree with hash indexes",
  "use_tools": true,
  "force_model": null,
  "bypass_cache": false
}
```

- `force_model`: `openai`, `gemini`, `claude`, `groq`, or `mock`; provider must be configured.
- `bypass_cache`: skip semantic cache for a fresh run.

Other endpoints: `GET /health`, `GET /api/metrics`.

## Routing policy and research validity

`evaluation/benchmarks.json` contains **illustrative seed scores**, not measured results. Do not present them as benchmark findings. Replace them with scores obtained from a labelled validation set. The supplied harness records provider, latency, reported cost and outputs; it intentionally does not invent an answer-quality score. Grade outputs with a documented rubric or ground truth, repeat runs, and compare:

1. One fixed model for all queries.
2. Adaptive routing.
3. Oracle upper bound (best model per query selected after seeing evaluation results).

Report answer quality, end-to-end latency, cost/query, cache hit rate, critique trigger rate and retry exhaustion separately. Keep a held-out test split so the router is not evaluated on the same examples used to tune it.

## Important implementation boundaries

This is a functional mini-project MVP, not a production multi-tenant service. The cache is in-memory and resets on restart; provider cost values are only populated when a provider reports usage/cost (many providers do not return dollar cost). SQL agent execution is intentionally conservative. The research agent requires a future corpus connector. The critique guard currently checks output presence and a small deterministic alignment heuristic; a rubric-based or separate judge model is a planned extension. API keys must remain in `.env` and must never be committed.

## Project layout

```text
backend/app/core/          settings and Stage-1 classifier
backend/app/providers/     provider adapters and local mock
backend/app/agents/        research, web and read-only SQL agents
backend/app/services/      cache, router and orchestrator
backend/tests/             unit and API tests
frontend/src/              React dashboard
evaluation/                seed benchmarks, query set and runner
```


## Account authentication and themes (v1.2)

The application now includes email/password registration and sign-in, a signed 12-hour bearer session, password hashing with PBKDF2-HMAC-SHA256, protected `/api/query` and `/api/metrics` endpoints, and a persistent dark/light theme preference. The frontend stores the bearer token in browser local storage; use HTTPS in deployment.

### Local authentication setup

No additional Python package is required. From the `backend` directory, set an application-specific signing secret before starting the API (PowerShell):

```powershell
$env:AUTH_SECRET_KEY = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
python -m uvicorn app.main:app --reload
```

The account database is created automatically at `backend/routelab_auth.db` when the backend is started from that directory. Back it up and exclude it from Git. The default development signing key is for local experimentation only; production startup refuses to run without `AUTH_SECRET_KEY`.

### Important production limitations

This is an initial single-instance authentication implementation, not a fully managed identity platform. It does not yet include email verification, password reset, MFA, account deletion, audit log retention, per-user request quotas, distributed login rate limiting, or multi-tenant data isolation for query history/cache. The SQLite account store requires persistent storage on hosts with ephemeral filesystems; otherwise, account data may be lost on restart or redeployment. For a public commercial launch, use a managed identity provider or independently security-review this implementation, add CSRF-safe cookie/session handling or a hardened token strategy, enforce rate limits, and complete a security review.
