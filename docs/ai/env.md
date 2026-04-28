# env.md — Environment Variables Reference

> Load this file when setting up a new project, configuring Vercel, or debugging missing env issues.

---

## .env.local — Full Template

```env
# ─── App Identity ────────────────────────────────────────────────
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_NAME=your-app-name          # used for admin role checks
NEXT_PUBLIC_DEPT=ops                         # data-dept value: sales|ops|people|finance|marketing|it|cs|leadership|shared
NEXT_PUBLIC_BRAND=hallsigns                  # data-brand value (omit if shared tool)
NEXT_PUBLIC_NAV_LAYOUT=topnav                # topnav (default) | sidenav

# ─── Clerk Auth ───────────────────────────────────────────────────
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
CLERK_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/onboarding

# ─── Admin Access ─────────────────────────────────────────────────
ADMIN_EMAILS="alice@proveli.com,bob@proveli.com"  # comma-separated, no spaces around commas

# ─── Database — Neon + Prisma Accelerate ─────────────────────────
DATABASE_URL="prisma://accelerate.prisma-data.net/?api_key=..."
DATABASE_URL_DIRECT="postgresql://user:pass@ep-xxx.us-east-1.aws.neon.tech/dbname?sslmode=require"

# ─── Vercel KV (rate limiting, caching) ──────────────────────────
# Auto-set by Vercel when KV store is connected. For local dev, copy from Vercel dashboard.
KV_URL=redis://...
KV_REST_API_URL=https://...
KV_REST_API_TOKEN=...
KV_REST_API_READ_ONLY_TOKEN=...

# ─── Vercel Blob ──────────────────────────────────────────────────
# Auto-set by Vercel when Blob store is connected.
BLOB_READ_WRITE_TOKEN=vercel_blob_rw_...

# ─── Vercel Cron ─────────────────────────────────────────────────
CRON_SECRET=...    # generate: openssl rand -hex 32

# ─── Internal API Auth ────────────────────────────────────────────
INTERNAL_API_KEY=proveli_live_...            # this app's key to call other services
INTERNAL_HMAC_SECRET=...                     # shared HMAC secret (write ops)
SERVICE_NAME=your-service-name               # this app's service identity
INTERNAL_SERVICE_IPS=1.2.3.4,5.6.7.8        # IP allowlist for callers
INTERNAL_ADMIN_API_KEY=proveli_live_...      # admin key for provisioning service keys

# ─── Email ────────────────────────────────────────────────────────
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=noreply@proveli-app.com

# ─── Monitoring ───────────────────────────────────────────────────
SENTRY_DSN=https://...
NEXT_PUBLIC_SENTRY_DSN=https://...           # client-side Sentry

# ─── Upstash Redis (only if Vercel KV is insufficient) ───────────
# UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
# UPSTASH_REDIS_REST_TOKEN=...

# ─── AI Providers ─────────────────────────────────────────────────
# Claude API (Anthropic)
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-4-5             # default model

# Gemini API (Google)
GOOGLE_AI_API_KEY=AIza...
GEMINI_MODEL=gemini-2.0-flash                 # default model

# Provider selection — which to use by default
AI_DEFAULT_PROVIDER=claude                    # claude | gemini

# ─── Google ADK + Vertex AI (only for ADK-enabled apps) ──────────
GOOGLE_CLOUD_PROJECT_ID=your-gcp-project
GOOGLE_CLOUD_REGION=us-central1
GOOGLE_IAP_AUDIENCE=/projects/{number}/apps/{project_id}
GOOGLE_ALLOWED_SERVICE_ACCOUNTS=agent@project.iam.gserviceaccount.com
VERTEX_AI_AGENT_ID=projects/.../agents/...   # set after first Vertex AI deploy
# Local dev only — never use key file in production (use Workload Identity)
# GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account-key.json
```

---

## NEXT_PUBLIC_ RULES

| Variable | Safe for NEXT_PUBLIC_? | Why |
|----------|----------------------|-----|
| Clerk Publishable Key | ✓ | Designed to be public |
| App URL | ✓ | Not sensitive |
| App Name / Dept / Brand | ✓ | UI metadata only |
| Sentry DSN | ✓ (use NEXT_PUBLIC_) | Client-side error tracking |
| Clerk Secret Key | ✗ | Server-only auth secret |
| DATABASE_URL | ✗ | DB credentials |
| BLOB_READ_WRITE_TOKEN | ✗ | Full blob write access |
| RESEND_API_KEY | ✗ | Email sending |
| CRON_SECRET | ✗ | Cron verification secret |
| INTERNAL_API_KEY | ✗ | Service auth secret |
| ADMIN_EMAILS | ✗ | Security — never expose admin list |
| KV_REST_API_TOKEN | ✗ | KV write access |
| ANTHROPIC_API_KEY | ✗ | Server-only AI key |
| GOOGLE_AI_API_KEY | ✗ | Server-only AI key |
| GOOGLE_APPLICATION_CREDENTIALS | ✗ | Service account — never expose |

---

## VERCEL SETUP

### Required env vars in Vercel dashboard (Production + Preview + Development)

```
App:
  NEXT_PUBLIC_APP_URL         → per environment (prod/preview/dev)
  NEXT_PUBLIC_APP_NAME        → your-app-name
  NEXT_PUBLIC_DEPT            → dept slug
  NEXT_PUBLIC_BRAND           → brand slug (if applicable)
  NEXT_PUBLIC_NAV_LAYOUT      → topnav | sidenav

Auth:
  NEXT_PUBLIC_CLERK_*         → from Clerk dashboard
  CLERK_SECRET_KEY            → from Clerk dashboard
  CLERK_WEBHOOK_SECRET        → from Clerk webhooks page
  ADMIN_EMAILS                → comma-separated admin emails

Database:
  DATABASE_URL                → Prisma Accelerate connection string
  DATABASE_URL_DIRECT         → Neon direct connection string

Storage & Cache:
  BLOB_READ_WRITE_TOKEN       → auto-set when Blob store connected
  KV_URL, KV_REST_API_*       → auto-set when KV store connected

Jobs:
  CRON_SECRET                 → random hex secret

Internal APIs:
  INTERNAL_API_KEY            → service key for calling other apps
  INTERNAL_HMAC_SECRET        → shared signing secret
  SERVICE_NAME                → this app's service name
  INTERNAL_SERVICE_IPS        → IP allowlist (if applicable)

Email:
  RESEND_API_KEY
  RESEND_FROM_EMAIL

Monitoring:
  SENTRY_DSN
  NEXT_PUBLIC_SENTRY_DSN

AI (if app uses AI features):
  ANTHROPIC_API_KEY             → Claude API key
  GOOGLE_AI_API_KEY             → Gemini API key
  AI_DEFAULT_PROVIDER           → claude | gemini
  ANTHROPIC_MODEL               → claude-sonnet-4-5 (or latest)
  GEMINI_MODEL                  → gemini-2.0-flash (or latest)

AI — ADK/Vertex AI (if app uses Google ADK):
  GOOGLE_CLOUD_PROJECT_ID
  GOOGLE_CLOUD_REGION
  GOOGLE_IAP_AUDIENCE
  GOOGLE_ALLOWED_SERVICE_ACCOUNTS
  VERTEX_AI_AGENT_ID            → set after first deploy to Vertex AI
```

### Neon branch-per-preview
Vercel + Neon integration creates a DB branch per preview deployment automatically.
Each PR gets isolated data — no cross-contamination.

---

## .gitignore REQUIREMENTS

```gitignore
# Environment — never commit real values
.env
.env.local
.env.development.local
.env.test.local
.env.production.local

# Commit this — keys without values:
# .env.example ← do NOT gitignore
```

---

## TSCONFIG — Minimum Required

```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "target": "ES2017",
    "lib": ["dom", "dom.iterable", "esnext"],
    "module": "esnext",
    "moduleResolution": "bundler",
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  }
}
```

---

## ESLINT — Minimum Required

```json
{
  "extends": [
    "next/core-web-vitals",
    "plugin:@typescript-eslint/strict",
    "plugin:@typescript-eslint/stylistic"
  ],
  "rules": {
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }],
    "@typescript-eslint/consistent-type-imports": "error",
    "@typescript-eslint/no-floating-promises": "error",
    "no-console": ["warn", { "allow": ["error", "warn"] }]
  }
}
```
