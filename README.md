# webhook-pipeline

A webhook-driven task processing pipeline — a simplified Zapier. Incoming webhooks are queued as jobs, processed by a background worker, and delivered to registered subscriber URLs.

```
Webhook → [Queue] → Worker → Action → Subscribers
```

---

## Quick Start

```bash
git clone <your-repo-url>
cd webhook-pipeline

# Copy env file (optional — defaults work with Docker)
cp .env.example .env

# Start everything
docker compose up --build
```

The API will be available at `http://localhost:3000`.

---

## How It Works

1. You create a **Pipeline** with an action type and config
2. You add **Subscribers** (URLs that will receive results)
3. You get a unique **webhook URL** for that pipeline
4. When a POST hits that URL → a **Job** is queued instantly (202 response)
5. The **Worker** picks up the job, runs the action, delivers results to all subscribers with retry logic

---

## API Reference

### Health Check

```
GET /health
```

---

### Pipelines

#### Create a pipeline
```
POST /pipelines
Content-Type: application/json

{
  "name": "My Pipeline",
  "action_type": "transform",
  "action_config": { "fields": ["name", "email"] }
}
```

Response:
```json
{
  "id": "uuid",
  "name": "My Pipeline",
  "source_token": "abc123...",
  "action_type": "transform",
  "action_config": { "fields": ["name", "email"] },
  "created_at": "..."
}
```

> Use `source_token` to build your webhook URL: `POST /webhooks/<source_token>`

#### List all pipelines
```
GET /pipelines
```

#### Get a pipeline (with subscribers)
```
GET /pipelines/:id
```

#### Update a pipeline
```
PUT /pipelines/:id
Content-Type: application/json

{
  "name": "New Name"
}
```

#### Delete a pipeline
```
DELETE /pipelines/:id
```

---

### Subscribers

#### Add a subscriber to a pipeline
```
POST /pipelines/:id/subscribers
Content-Type: application/json

{
  "url": "https://your-server.com/receive"
}
```

#### Remove a subscriber
```
DELETE /pipelines/subscribers/:subscriberId
```

---

### Webhooks

#### Trigger a pipeline
```
POST /webhooks/:source_token
Content-Type: application/json

{
  "name": "Alice",
  "email": "alice@example.com",
  "orderId": "ORD-999"
}
```

Response `202 Accepted`:
```json
{
  "message": "Webhook accepted",
  "job_id": "uuid",
  "status": "pending"
}
```

---

### Jobs

#### List jobs
```
GET /jobs
GET /jobs?pipeline_id=<id>
GET /jobs?status=pending
GET /jobs?limit=20&offset=0
```

#### Get job details + delivery attempts
```
GET /jobs/:id
```

Response includes the full job and all delivery attempts:
```json
{
  "id": "uuid",
  "status": "completed",
  "payload": { ... },
  "result": { ... },
  "delivery_attempts": [
    {
      "subscriber_url": "https://...",
      "status": "success",
      "response_code": 200,
      "attempt_number": 1
    }
  ]
}
```

---

## Action Types

### `transform`
Picks only the specified fields from the incoming payload. Useful for stripping sensitive data.

```json
{
  "action_type": "transform",
  "action_config": {
    "fields": ["name", "email", "orderId"]
  }
}
```

---

### `template`
Renders a text template using `{{key}}` placeholders filled from the payload.

```json
{
  "action_type": "template",
  "action_config": {
    "template": "Hello {{name}}, your order {{orderId}} has been confirmed!"
  }
}
```

Result:
```json
{ "output": "Hello Alice, your order ORD-999 has been confirmed!", "original": { ... } }
```

---

### `http_request`
Fetches data from an external URL and merges the response into the payload.

```json
{
  "action_type": "http_request",
  "action_config": {
    "url": "https://api.example.com/enrich",
    "method": "POST",
    "merge_key": "enriched"
  }
}
```

For `GET` requests: calls the URL and merges the response under `merge_key`.
For `POST` requests: sends the current payload as the request body.

---

## Example: Full Walkthrough

```bash
# 1. Create a pipeline
curl -X POST http://localhost:3000/pipelines \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Order Notifier",
    "action_type": "template",
    "action_config": {
      "template": "New order {{orderId}} from {{name}} for ${{amount}}"
    }
  }'
# → note the source_token in the response

# 2. Add a subscriber
curl -X POST http://localhost:3000/pipelines/<pipeline_id>/subscribers \
  -H "Content-Type: application/json" \
  -d '{ "url": "https://webhook.site/your-unique-url" }'

# 3. Fire a webhook
curl -X POST http://localhost:3000/webhooks/<source_token> \
  -H "Content-Type: application/json" \
  -d '{ "orderId": "ORD-42", "name": "Alice", "amount": "99.99" }'

# 4. Check job status
curl http://localhost:3000/jobs/<job_id>
```

---

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│  Docker Compose                                            │
│                                                            │
│  ┌──────────┐    ┌──────────────┐    ┌──────────────────┐ │
│  │ postgres │◄───│   api        │    │     worker       │ │
│  │          │    │  (Express)   │    │  (poll loop)     │ │
│  │          │    │              │    │                  │ │
│  │  jobs    │◄───│ POST /webhook│    │ claim job        │ │
│  │  pipelines    │ → queue job  │    │ run action       │ │
│  │  subscribers  │              │    │ deliver results  │ │
│  │  delivery │    └──────────────┘    └──────────────────┘ │
│  └──────────┘                                              │
└────────────────────────────────────────────────────────────┘
```

### Key Design Decisions

**PostgreSQL as a job queue (not Redis)**
Using `SELECT ... FOR UPDATE SKIP LOCKED` lets PostgreSQL act as a reliable job queue without adding another dependency. Jobs are transactional — if the worker crashes mid-job, the row stays `processing` and can be recovered. This approach trades throughput for simplicity, which is appropriate here.

**Async processing (202 Accepted)**
Webhooks return immediately without waiting for the action or delivery. This prevents timeouts from slow downstream systems and lets the sender know the event was received.

**Worker as a separate process**
The worker runs as its own Docker service. This means you can scale workers independently of the API, and a worker crash doesn't take down the HTTP server.

**Exponential backoff for delivery**
Failed deliveries retry with delays of 2s → 4s → 8s. All attempts are logged to `delivery_attempts` so you can audit exactly what happened per subscriber.

**Concurrent subscriber delivery**
All subscribers for a job receive results concurrently (`Promise.all`), so one slow subscriber doesn't block others.

---

## Development (without Docker)

```bash
npm install

# Start a local Postgres first, then:
cp .env.example .env
# Edit DATABASE_URL to point to your local Postgres

npm run dev:api     # Terminal 1 — starts the API
npm run dev:worker  # Terminal 2 — starts the worker
```

---

## Tests

```bash
npm test
```

Tests cover all three action types and the action dispatcher.

---

## Project Structure

```
src/
├── api/
│   ├── server.ts          # Express app + startup
│   └── routes/
│       ├── pipelines.ts   # CRUD for pipelines & subscribers
│       ├── webhooks.ts    # Webhook ingestion
│       └── jobs.ts        # Job status & history
├── worker/
│   └── index.ts           # Background polling loop
├── actions/
│   ├── index.ts           # Dispatcher
│   ├── transform.ts       # Pick fields
│   ├── template.ts        # String interpolation
│   └── http_request.ts    # External HTTP fetch
├── delivery/
│   └── index.ts           # Subscriber delivery + retry
├── db/
│   ├── index.ts           # Pool + query helpers
│   └── migrations/
│       └── 001_init.sql   # Schema
└── types/
    └── index.ts           # Shared TypeScript types
```
