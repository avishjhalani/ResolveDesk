# ResolveDesk

**Live Demo:** https://resolvedesk-exmk.onrender.com/ *(hosted on Render free tier — allow ~30–50s for cold wake-up on first visit)*

AI-powered customer support and dispute resolution platform built with **LangGraph**, **FastAPI**, **Groq**, **Gemini Vision**, **ChromaDB**, **AWS S3**, and **React / TypeScript**.

![ResolveDesk HITL Review](docs/screenshots/hitl_review.jpg)
![ResolveDesk Resolved Replacement](docs/screenshots/resolved_replacement.jpg)

ResolveDesk handles both general company/policy Q&A and full order-dispute triage (defect evidence inspection, policy RAG, risk scoring, automated refunds under $50, and Human-in-the-Loop supervisor escalation) through a dual-view Customer Chat & Support Supervisor Console.

## Architecture

```text
Customer Message + Optional Photo (AWS S3)
        │
        ▼
  [guardrail] ──(prompt injection)──▶ TERMINATED
        │
        ▼
[context_enricher] ──(intent: SUPPORT_QA)──▶ [policy_rag (ChromaDB)] ──▶ [chat_responder]
        │
        │ (intent: DISPUTE_CLAIM)
        ▼
[damage_inspector (PIL + LLM)] ──▶ [policy_rag] ──▶ [risk_evaluator]
                                                          │
                         ┌────────────────────────────────┼───────────────────┐
                         ▼                                ▼                   ▼
                   AUTO_APPROVE (<$50)              REQUIRE_HITL (>=$50)    REJECT (Final Sale)
                         │                                │
                         ▼                                ▼
                    [executor]                   [human_review (interrupt)]
                                                          │
                                                          ▼
                                                     [executor]
```

## Key Features

- **Dual-Intent Support Bot (`SUPPORT_QA` & `DISPUTE_CLAIM`):** Answers general return/refund policy questions directly from [refund_policy.md](data/policies/refund_policy.md) via ChromaDB RAG, or resolves order disputes without requiring the customer to memorize an Order ID.
- **Human-in-the-Loop (HITL) Escalation:** Uses LangGraph `interrupt()` to pause high-value (`>= $50`) or high-velocity claims until a supervisor approves a full refund, partial refund, replacement RMA, or rejection.
- **AWS S3 Evidence Storage:** Streams customer defect photos to AWS S3 with presigned URLs (falling back to local disk when AWS credentials are not configured).
- **200-Order Seed Dataset:** Includes 200 orders across 16 SKUs, 30 customer profiles, and catalog/defect product images in `test/` and `data/media/`.
- **Interactive Demo Simulator:** Built-in scenario bar (`Headset $180`, `Mousepad $35`, `Keyboard $45`, `Prompt Injection`) so reviewers can test every workflow path in under a minute.

## Quickstart (Local)

1. **Configure environment:**
   ```bash
   cp .env.example .env
   # Add your GROQ_API_KEY (AWS S3 vars are optional)
   ```

2. **Start Backend:**
   ```bash
   python -m venv .venv
   # Activate venv, then:
   pip install -r requirements.txt
   uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```

3. **Start Frontend:**
   ```bash
   cd frontend-ui
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

## Single-Container Docker / Web Hosting (Render, Railway, Fly.io)

The included [Dockerfile](Dockerfile) builds `frontend-ui/dist` and serves both the React app and FastAPI backend from a single process on `$PORT` (default `8000`), with a health check at `GET /api/health`.

```bash
docker build -t resolvedesk .
docker run -p 8000:8000 --env-file .env resolvedesk
```

## Running Tests

```bash
pytest evals/test_graph_e2e.py -v
```

Covers clean initial state, Order-ID-free lookups (`ORD-101`, `ORD-202`, `ORD-303`), Final Sale rejection (`ORD-404`), prompt-injection blocking, supervisor replacement + stateful follow-up, live S3 upload/inspection, and general policy Q&A.
