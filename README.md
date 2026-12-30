# LendLoop

**Borrow what you need. Lend what you don't.**

LendLoop is a neighborhood tool-lending board built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Clerk**, **Convex** (database, backend functions, HTTP endpoints, and server-side RBAC), and self-hosted **n8n** workflows secured with bidirectional **HMAC-SHA256** verification.

---

## Repository Structure

```text
.
├── convex/                        # Convex schema, Clerk auth config, RBAC queries/mutations, HTTP endpoints
│   ├── schema.ts                  # users, tools, loans, automationLogs (with idempotency index)
│   ├── auth.config.ts             # Clerk JWT issuer configuration
│   ├── lib/auth.ts                # Server-side requireUser, requireAdmin, ownership guards
│   ├── lib/hmac.ts                # Web Crypto HMAC-SHA256 signing & constant-time verification
│   ├── users.ts                   # User sync + Admin Trusted Lender mutations
│   ├── tools.ts                   # Minimized public query + authenticated CRUD with RBAC
│   ├── loans.ts                   # Borrow requests, approve/decline/return, overdue & idempotent logs
│   ├── notifications.ts           # Internal action dispatching minimal HMAC-signed webhooks to n8n
│   └── http.ts                    # GET /api/overdue-loans & POST /api/reminder-status
├── next-app/                      # Production Next.js App Router + Clerk + Convex frontend
│   ├── src/middleware.ts          # Clerk route protection
│   └── src/app/                   # Public page (/), Auth routes, Authenticated dashboard (/dashboard)
├── n8n/                           # Clean, exportable n8n workflows (zero hardcoded secrets)
│   ├── request-notification.json  # Webhook -> HMAC verify -> minimal notification
│   ├── overdue-reminders.json     # Daily cron -> signed GET -> reminders -> signed idempotent POST
│   └── error-workflow.json        # Centralized visible failure logging & alerting
├── src/ & server.ts               # Interactive local preview server mirroring Convex RBAC & HMAC APIs
├── docker-compose.yml             # Self-hosted n8n container setup
└── .env.example                   # Complete environment variable template
```

---

## 1. Local Setup Steps

### A. Run the Interactive Preview (Zero External Accounts Required)
To immediately explore the UI, test Member vs. Admin RBAC, and verify HMAC-SHA256 endpoints locally:

```bash
npm install
npm test
npm run dev
# Open http://localhost:3000
```

### B. Full Production Stack (Next.js + Clerk + Convex + n8n)

1. **Configure Environment Variables**
   ```bash
   cp .env.example .env
   cp .env.example next-app/.env.local
   ```
   Generate a strong 32-byte HMAC secret:
   ```bash
   openssl rand -hex 32
   ```
   Paste it into `HMAC_SHARED_SECRET` in both `.env` (for n8n) and your Convex Dashboard environment variables.

2. **Configure Clerk**
   - Create a Clerk application and copy `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` into `next-app/.env.local`.
   - In Clerk Dashboard -> **JWT Templates**, create a **Convex** template and copy the Issuer URL into `CLERK_JWT_ISSUER_DOMAIN` in Convex environment variables.

3. **Start Convex Backend**
   ```bash
   npx convex dev
   ```
   In the Convex Dashboard (**Settings -> Environment Variables**), set:
   - `CLERK_JWT_ISSUER_DOMAIN`
   - `HMAC_SHARED_SECRET`
   - `N8N_WEBHOOK_URL` (e.g., `http://host.docker.internal:5678/webhook/lendloop-request-notification` or your tunnel URL)
   - `ADMIN_CLERK_IDS` (optional comma-separated Clerk user IDs to bootstrap admin accounts)

4. **Start Self-Hosted n8n via Docker**
   ```bash
   docker compose up -d
   ```
   - Open `http://localhost:5678` and finish initial owner setup.
   - Import all three workflows from `/n8n/` (mounted read-only at `/workflows` inside the container):
     1. `n8n/error-workflow.json` — import first and note its workflow name/ID.
     2. `n8n/request-notification.json` — attach `LendLoop — Error Handler` under **Workflow Settings -> Error Workflow**, then toggle **Active**.
     3. `n8n/overdue-reminders.json` — attach `LendLoop — Error Handler` under **Workflow Settings -> Error Workflow**, then toggle **Active**.

5. **Run the Next.js App Router Frontend**
   ```bash
   cd next-app
   npm install
   npm run dev
   ```

---

## 2. Environment Variables

| Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js (Client) | Clerk publishable key for sign-in UI |
| `CLERK_SECRET_KEY` | Next.js (Server) | Clerk server-side middleware & token verification |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex (Server) | Trusted Clerk JWT issuer domain for `convex/auth.config.ts` |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js (Client) | Convex deployment URL for React hooks |
| `CONVEX_SITE_URL` | n8n (Server) | Convex HTTP Actions base URL (`*.convex.site`) for `/api/overdue-loans` & `/api/reminder-status` |
| `ADMIN_CLERK_IDS` | Convex (Server) | Optional comma-separated Clerk user IDs bootstrapped as `admin` |
| `HMAC_SHARED_SECRET` | Convex + n8n (Server) | Shared 256-bit secret for bidirectional HMAC-SHA256 signing & verification |
| `N8N_WEBHOOK_URL` | Convex (Server) | Target webhook URL for `n8n/request-notification.json` |
| `NOTIFICATION_SINK_URL` | n8n (Server) | Outbound destination for minimal-data loan notifications & overdue reminders |
| `ERROR_ALERT_WEBHOOK_URL` | n8n (Server) | Ops webhook destination for `n8n/error-workflow.json` failure alerts |

---

## 3. System Architecture & Data Flow

```mermaid
flowchart LR
  Visitor[Public Visitor] -->|GET listPublicAvailable| Convex[(Convex DB & Functions)]
  Member[Signed-In User / Admin] -->|Clerk JWT| NextApp[Next.js App Router]
  NextApp -->|RBAC Queries & Mutations| Convex

  Convex -->|POST N8N_WEBHOOK_URL\nx-lendloop-signature\nMinimal JSON: loanId, toolName, status, dates| N8NReq[n8n: request-notification.json]
  N8NReq -->|Verify HMAC + 5m Replay Window| Sink[Notification Sink]

  Cron[n8n: overdue-reminders.json\nDaily 09:00] -->|GET /api/overdue-loans\nHMAC-SHA256| ConvexHTTP[Convex HTTP Router]
  ConvexHTTP -->|Minimal overdue list| Cron
  Cron -->|Send reminder| Sink
  Cron -->|POST /api/reminder-status\nHMAC-SHA256 + idempotencyKey loanId:YYYY-MM-DD| ConvexHTTP
  ConvexHTTP -->|Deduplicated write| Convex

  N8NReq -.->|On failure after 3 retries| N8NErr[n8n: error-workflow.json]
  Cron -.->|On failure after 3 retries| N8NErr
  N8NErr -->|Structured PII-free alert| Ops[Error Alert Sink]
```

---

## 4. Security & Data-Minimization Decisions

- **Strict Public Data Minimization**: The unauthenticated `tools.listPublicAvailable` query (`GET /api/public/tools`) projects **only** `{ id, name, category }` for `available` tools. Lender names, emails, neighborhoods, owner IDs, descriptions, and loan history never leave the server publicly.
- **Server-Side Convex RBAC (Not UI-Only)**:
  - Every authenticated query and mutation verifies `ctx.auth.getUserIdentity()` and resolves the caller's role (`"user"` or `"admin"`) directly from the `users` table—never trusting role claims passed from client arguments.
  - `"user"` accounts can create/edit/delete **only** their own listings and approve/decline/return **only** requests involving their own tools or borrowing.
  - `"admin"` accounts can remove any listing, view all loans across users (`listAllLoansAdmin`), and toggle `"Trusted Lender"` badges (`setTrustedLender`).
- **Bidirectional HMAC-SHA256 Verification with Replay Protection**:
  - **Convex -> n8n**: `convex/notifications.ts` signs `${timestamp}.${rawBody}` with `HMAC_SHARED_SECRET` and sends `x-lendloop-signature` and `x-lendloop-timestamp`. `n8n/request-notification.json` validates the 5-minute replay window and compares digests with `crypto.timingSafeEqual` before forwarding.
  - **n8n -> Convex**: `n8n/overdue-reminders.json` signs both `GET /api/overdue-loans` and `POST /api/reminder-status`. `convex/http.ts` enforces constant-time Web Crypto HMAC verification and rejects invalid or expired signatures with HTTP `401`.
- **Secret Isolation**: Zero hardcoded secrets exist in source code or `/n8n/*.json`. All secrets are injected exclusively via environment variables (`.env` / Convex Dashboard / n8n `$env`).
- **Idempotent Reminder Write-Backs**: Each daily overdue reminder generates a deterministic key (`${loanId}:${YYYY-MM-DD}`). Convex checks the `by_idempotency_key` index before inserting an `automationLogs` entry, guaranteeing that retries never create duplicate reminder logs or alerts.
- **Retry & Visible Failure Handling**: All HTTP request nodes in `/n8n/*.json` enable `retryOnFail` (`maxTries: 3`) and route unhandled failures to `n8n/error-workflow.json`, which logs and dispatches a structured PII-free incident alert.

---

## 5. What I Would Change for Production

1. **Zero-Downtime HMAC Key Rotation**: Support a `HMAC_SHARED_SECRET_PREVIOUS` fallback window and a `x-lendloop-key-id` header so signing keys can be rotated on a 90-day schedule without dropping in-flight webhooks.
2. **Rate Limiting & Abuse Protection**: Place edge rate limiting (e.g., Upstash Redis / Cloudflare WAF) in front of `/api/overdue-loans`, `/api/reminder-status`, and borrow-request mutations to prevent spam and brute-force traffic.
3. **Dead-Letter Queue (DLQ) & Replay Tooling**: Persist failed outbound webhook dispatches from Convex into a dedicated `webhookOutbox` table with exponential backoff and an admin replay action so transient n8n outages never lose notifications.
4. **Centralized Observability & Alerting**: Integrate Sentry + OpenTelemetry structured logging across Next.js, Convex actions, and n8n error webhooks with SLO alerting on webhook failure rates and overdue-job heartbeats.
5. **Immutable Admin Audit Logs**: Record every privileged action (admin listing removal, Trusted Lender toggle, role change) in an append-only `auditLogs` table with actor ID, target ID, reason, and timestamp.
6. **Managed Secrets & Hardened Self-Hosting**: Store `HMAC_SHARED_SECRET` and Clerk keys in a managed secret manager (AWS Secrets Manager / GCP Secret Manager / Doppler), terminate TLS via a reverse proxy in front of n8n, and back n8n with managed PostgreSQL rather than SQLite.
