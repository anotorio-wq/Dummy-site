# adk.md — Google Agent Developer Kit (ADK) Patterns

> Load this file when integrating with Google ADK, Vertex AI Agent Engine, or the
> Gemini Enterprise Agent Platform.
> Also read `docs/ai/ai-agents.md` for the general agent patterns this builds on top of.

---

## WHAT ADK IS — AND YOUR ROLE IN IT

Google ADK is a framework for building, deploying, and orchestrating AI agents on Vertex AI.
In the Proveli architecture:

```
Google Gemini Enterprise Agent Platform
  └── Root Orchestrator Agent (Google-managed)
        ├── Sub-Agent: Data Retrieval     ← calls your /api/agent/actions/*
        ├── Sub-Agent: Record Management  ← calls your /api/agent/actions/*
        └── Sub-Agent: Reporting          ← calls your /api/agent/actions/*

Your Proveli App = the tool layer
Your /api/agent/* endpoints = ADK Function Tools
```

Your apps don't run the ADK runtime — Google does. You expose structured endpoints that ADK agents call as tools. Your job is to make those endpoints ADK-compatible.

---

## ADK TOOL SCHEMA FORMAT

ADK expects tools declared in OpenAPI 3.0 format. Your Zod schemas must produce valid OpenAPI when converted.

### Tool Declaration for ADK

```typescript
// lib/ai/adk/tool-declarations.ts
// Converts your TOOL_REGISTRY into ADK-compatible OpenAPI declarations

import { zodToJsonSchema } from 'zod-to-json-schema';
import { TOOL_REGISTRY } from '@/lib/ai/tools/registry';

export interface ADKFunctionDeclaration {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required: string[];
  };
}

export function getADKToolDeclarations(): ADKFunctionDeclaration[] {
  return TOOL_REGISTRY.map(tool => {
    const jsonSchema = zodToJsonSchema(tool.parameters, {
      $refStrategy: 'none',    // ADK does not support $ref
      definitionPath: 'definitions',
    }) as any;

    return {
      name: tool.name,         // snake_case — ADK requirement
      description: tool.description,
      parameters: {
        type: 'object',
        properties: jsonSchema.properties ?? {},
        required: jsonSchema.required ?? [],
      },
    };
  });
}

// Expose as a discovery endpoint — ADK agents fetch this to know what tools exist
// app/api/agent/tools/route.ts
export async function GET() {
  const declarations = getADKToolDeclarations();
  return NextResponse.json({
    tools: declarations,
    version: '1.0',
    appName: process.env.NEXT_PUBLIC_APP_NAME,
    serviceId: process.env.SERVICE_NAME,
  });
}
```

### ADK Tool Naming Rules

```
✓ snake_case always:         get_inventory_level, create_transfer
✓ Verb + noun pattern:       get_, create_, update_, delete_, list_, search_
✓ Specific and unambiguous:  create_inventory_transfer (not just create_transfer)
✓ Max 64 characters
✗ Never camelCase:           getInventoryLevel (ADK rejects this)
✗ Never spaces or hyphens:   get-inventory-level
✗ Never generic names:       do_thing, process_data
```

---

## ADK SESSION STATE

ADK has three state scopes. Your app must store and propagate them correctly.

```
session.*  → Lives for one conversation turn — temp working memory
user.*     → Persists across sessions for a specific user
app.*      → Global state across all users in the app
```

### Receiving ADK State

ADK passes state in request headers and body. Parse it at the agent endpoint:

```typescript
// lib/ai/adk/session.ts
import { z } from 'zod';
import { prisma } from '@/lib/prisma';

const ADKContextSchema = z.object({
  session_id: z.string(),
  user_id: z.string(),
  app_name: z.string(),
  state: z.object({
    session: z.record(z.unknown()).optional().default({}),
    user: z.record(z.unknown()).optional().default({}),
    app: z.record(z.unknown()).optional().default({}),
  }).optional().default({}),
});

export type ADKContext = z.infer<typeof ADKContextSchema>;

export function parseADKContext(req: Request): ADKContext | null {
  try {
    // ADK passes context in X-ADK-Context header as base64 JSON
    const header = req.headers.get('x-adk-context');
    if (!header) return null;
    const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf-8'));
    return ADKContextSchema.parse(decoded);
  } catch {
    return null;
  }
}

// Persist ADK user state to your DB so it survives across sessions
export async function syncADKUserState(
  adkContext: ADKContext,
  organizationId: string
): Promise<void> {
  if (!adkContext.state.user || Object.keys(adkContext.state.user).length === 0) return;

  await prisma.agentSession.upsert({
    where: { adkSessionId: adkContext.session_id },
    create: {
      adkSessionId: adkContext.session_id,
      organizationId,
      userId: adkContext.user_id,
      provider: 'adk',
      adkUserState: adkContext.state.user,
      adkAppState: adkContext.state.app,
      status: 'ACTIVE',
    },
    update: {
      adkUserState: adkContext.state.user,
      adkAppState: adkContext.state.app,
      updatedAt: new Date(),
    },
  });
}

// Return state updates back to ADK in the response
export function buildADKStateResponse(
  result: unknown,
  stateUpdates?: {
    session?: Record<string, unknown>;
    user?: Record<string, unknown>;
    app?: Record<string, unknown>;
  }
): Record<string, unknown> {
  return {
    result,
    state_delta: stateUpdates ?? {},  // ADK merges this into its state
  };
}
```

---

## ADK-COMPATIBLE ACTION ENDPOINT

Extends the base agent action endpoint to handle ADK context, state, and response format.

```typescript
// app/api/agent/actions/[action]/route.ts (ADK-enhanced version)
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateService } from '@/lib/internal-auth';
import { verifyGoogleServiceAccount } from '@/lib/ai/adk/google-auth';
import { parseADKContext, syncADKUserState, buildADKStateResponse } from '@/lib/ai/adk/session';
import { getTool } from '@/lib/ai/tools/registry';
import { executeToolCall } from '@/lib/ai/tools/executor';
import { generateRequestId } from '@/lib/request-id';

const ADKActionSchema = z.object({
  // ADK wraps tool call arguments under "input"
  input: z.record(z.unknown()),
  // ADK passes idempotency key in header — also accept in body
  idempotency_key: z.string().optional(),
  dry_run: z.boolean().default(false),
  // Delegated user context from ADK
  delegated_user_id: z.string().optional(),
  organization_id: z.string(),
});

export async function POST(
  req: NextRequest,
  { params }: { params: { action: string } }
) {
  const requestId = req.headers.get('x-request-id') ?? generateRequestId();

  // 1. Auth — accept either service API key OR Google service account JWT
  const isGoogleAuth = req.headers.get('x-goog-iap-jwt-assertion') !== null;

  if (isGoogleAuth) {
    // Vertex AI Agent Engine uses Google IAP JWT
    const verified = await verifyGoogleServiceAccount(req);
    if (!verified) {
      return NextResponse.json({ error: 'Invalid Google service account token' }, { status: 401 });
    }
  } else {
    // Internal service API key (non-ADK callers)
    const auth = await authenticateService(req, `execute:${params.action}`);
    if ('error' in auth) return auth.error;
  }

  // 2. Parse ADK context from header if present
  const adkContext = parseADKContext(req);

  // 3. Parse body
  const body = await req.json();
  const parsed = ADKActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', issues: parsed.error.issues, requestId },
      { status: 400 }
    );
  }

  // 4. Sync ADK state if present
  if (adkContext) {
    await syncADKUserState(adkContext, parsed.data.organization_id);
  }

  // 5. Find tool
  const tool = getTool(params.action);
  if (!tool) {
    return NextResponse.json({ error: `Unknown action: ${params.action}`, requestId }, { status: 404 });
  }

  // 6. Build execution context — use delegated user from ADK if provided
  const executionContext = {
    userId: parsed.data.delegated_user_id ?? 'adk-system',
    organizationId: parsed.data.organization_id,
    agentSessionId: adkContext?.session_id ?? requestId,
    dryRun: parsed.data.dry_run,
    requestId,
  };

  // 7. Execute
  const result = await executeToolCall(
    { id: requestId, name: params.action, arguments: parsed.data.input },
    executionContext
  );

  // 8. Return ADK-compatible response (includes state delta)
  const response = buildADKStateResponse(result, {
    session: { lastAction: params.action, lastActionTime: new Date().toISOString() },
  });

  return NextResponse.json(response, {
    status: result.success ? 200 : 422,
    headers: {
      'X-Request-ID': requestId,
      'X-ADK-Tool-Name': params.action,
    },
  });
}
```

---

## GOOGLE SERVICE ACCOUNT AUTH

Vertex AI Agent Engine authenticates using Google IAP JWT tokens — different from API keys.

```typescript
// lib/ai/adk/google-auth.ts
import { OAuth2Client } from 'google-auth-library';

const client = new OAuth2Client();

// Allowed service accounts that can call your endpoints
const ALLOWED_SERVICE_ACCOUNTS = (process.env.GOOGLE_ALLOWED_SERVICE_ACCOUNTS ?? '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

export async function verifyGoogleServiceAccount(req: Request): Promise<boolean> {
  try {
    // Vertex AI sends IAP JWT in this header
    const iapJwt = req.headers.get('x-goog-iap-jwt-assertion');
    if (!iapJwt) return false;

    const audience = process.env.GOOGLE_IAP_AUDIENCE; // /projects/{number}/apps/{project_id}
    if (!audience) {
      console.error('[adk] GOOGLE_IAP_AUDIENCE not set');
      return false;
    }

    const ticket = await client.verifyIdToken({ idToken: iapJwt, audience });
    const payload = ticket.getPayload();
    if (!payload?.email) return false;

    // Verify the service account email is in the allowlist
    if (ALLOWED_SERVICE_ACCOUNTS.length > 0) {
      return ALLOWED_SERVICE_ACCOUNTS.includes(payload.email);
    }

    // If no allowlist set — verify it's a Google service account (.iam.gserviceaccount.com)
    return payload.email.endsWith('.iam.gserviceaccount.com');
  } catch (error) {
    console.error('[adk] Google service account verification failed:', error);
    return false;
  }
}

// For ADK Agent-to-Agent calls — verify the calling agent's identity
export async function verifyADKAgentToken(token: string): Promise<{
  valid: boolean;
  agentId?: string;
  projectId?: string;
}> {
  try {
    const ticket = await client.verifyIdToken({ idToken: token });
    const payload = ticket.getPayload();
    return {
      valid: true,
      agentId: payload?.sub,
      projectId: payload?.aud as string,
    };
  } catch {
    return { valid: false };
  }
}
```

---

## AGENT-TO-AGENT (A2A) PROTOCOL

When one Proveli app calls another as a sub-agent via ADK, use Google's A2A standard.

### A2A Agent Card

Every app that can be called as a sub-agent must expose an Agent Card:

```typescript
// app/.well-known/agent.json/route.ts
// Google ADK discovers your agent capabilities via this endpoint
import { NextResponse } from 'next/server';
import { getADKToolDeclarations } from '@/lib/ai/adk/tool-declarations';

export async function GET() {
  return NextResponse.json({
    // A2A Agent Card schema
    name: process.env.NEXT_PUBLIC_APP_NAME,
    description: process.env.NEXT_PUBLIC_APP_DESCRIPTION ?? '',
    version: '1.0.0',
    url: process.env.NEXT_PUBLIC_APP_URL,

    // Auth method this agent accepts
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json'],

    capabilities: {
      streaming: true,     // supports SSE streaming
      pushNotifications: false,
    },

    // Tools this agent exposes
    skills: getADKToolDeclarations().map(tool => ({
      id: tool.name,
      name: tool.name,
      description: tool.description,
      inputModes: ['application/json'],
      outputModes: ['application/json'],
    })),

    // Auth requirements
    authentication: {
      schemes: ['bearer'],  // API key in Authorization header
    },
  });
}
```

### Calling Another Proveli App as a Sub-Agent (A2A)

```typescript
// lib/ai/adk/a2a-client.ts
// Call another Proveli app as an ADK sub-agent

import { signRequest } from '@/lib/hmac';
import { generateRequestId } from '@/lib/request-id';

interface A2ACallParams {
  targetAppUrl: string;         // e.g. https://inventory.proveli-app.com
  action: string;               // tool name to call
  input: Record<string, unknown>;
  context: {
    userId: string;
    organizationId: string;
    agentSessionId: string;
  };
  dryRun?: boolean;
}

export async function callSubAgent(params: A2ACallParams): Promise<unknown> {
  const requestId = generateRequestId();
  const idempotencyKey = `${params.agentSessionId ?? ''}-${params.action}-${requestId}`;
  const body = JSON.stringify({
    input: params.input,
    idempotency_key: idempotencyKey,
    dry_run: params.dryRun ?? false,
    delegated_user_id: params.context.userId,
    organization_id: params.context.organizationId,
  });

  const signature = signRequest(body, process.env.INTERNAL_HMAC_SECRET!);

  const res = await fetch(`${params.targetAppUrl}/api/agent/actions/${params.action}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.INTERNAL_API_KEY}`,
      'Content-Type': 'application/json',
      'X-Request-ID': requestId,
      'X-Service-Name': process.env.SERVICE_NAME ?? 'unknown',
      'X-Signature': signature,
      'X-Timestamp': Date.now().toString(),
      'X-ADK-Session-ID': params.context.agentSessionId,
    },
    body,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(`Sub-agent call failed: ${err.error} (requestId: ${requestId})`);
  }

  return res.json();
}
```

---

## STRUCTURED LOGGING FOR VERTEX AI

Vertex AI Agent Engine expects logs in Google Cloud Logging format. Axiom also supports this format.

```typescript
// lib/ai/adk/logger.ts
// Structured logger that satisfies both Vertex AI and Axiom ingestion

type LogSeverity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

interface ADKLogEntry {
  severity: LogSeverity;
  message: string;
  timestamp: string;
  // ADK-specific fields
  agent_session_id?: string;
  tool_name?: string;
  organization_id?: string;
  user_id?: string;
  request_id?: string;
  duration_ms?: number;
  [key: string]: unknown;
}

export function adkLog(severity: LogSeverity, message: string, fields: Partial<ADKLogEntry> = {}): void {
  const entry: ADKLogEntry = {
    severity,
    message,
    timestamp: new Date().toISOString(),
    service: process.env.SERVICE_NAME,
    app: process.env.NEXT_PUBLIC_APP_NAME,
    environment: process.env.NODE_ENV,
    ...fields,
  };

  // Output as JSON — Vertex AI and Axiom both ingest structured JSON logs
  console.log(JSON.stringify(entry));
}

// Convenience wrappers
export const adkLogger = {
  info:  (msg: string, fields?: Partial<ADKLogEntry>) => adkLog('INFO', msg, fields),
  warn:  (msg: string, fields?: Partial<ADKLogEntry>) => adkLog('WARNING', msg, fields),
  error: (msg: string, fields?: Partial<ADKLogEntry>) => adkLog('ERROR', msg, fields),
  debug: (msg: string, fields?: Partial<ADKLogEntry>) => adkLog('DEBUG', msg, fields),
};
```

---

## ADK CALLBACKS

ADK wraps your tool calls with lifecycle callbacks. Structure your endpoints to support them.

```typescript
// lib/ai/adk/callbacks.ts
// Callback hooks ADK fires around tool execution
// Implement these to add observability, validation, or side effects

export interface ADKCallbackContext {
  toolName: string;
  sessionId: string;
  userId: string;
  organizationId: string;
  requestId: string;
}

// Called BEFORE tool executes — return false to abort
export async function beforeToolExecution(
  ctx: ADKCallbackContext,
  args: Record<string, unknown>
): Promise<{ proceed: boolean; reason?: string }> {
  // Example: enforce org-level tool permissions
  const toolPermission = await prisma.orgToolPermission.findFirst({
    where: { organizationId: ctx.organizationId, toolName: ctx.toolName, enabled: true },
  });

  if (!toolPermission) {
    adkLogger.warn('Tool not enabled for org', { ...ctx });
    return { proceed: false, reason: `Tool ${ctx.toolName} is not enabled for this organization` };
  }

  adkLogger.info('Tool execution starting', { ...ctx, args });
  return { proceed: true };
}

// Called AFTER tool executes — for logging, side effects
export async function afterToolExecution(
  ctx: ADKCallbackContext,
  result: unknown,
  durationMs: number
): Promise<void> {
  adkLogger.info('Tool execution complete', { ...ctx, durationMs, success: true });
}

// Called when tool FAILS
export async function onToolError(
  ctx: ADKCallbackContext,
  error: Error,
  durationMs: number
): Promise<void> {
  adkLogger.error('Tool execution failed', {
    ...ctx,
    durationMs,
    errorMessage: error.message,
  });
}
```

---

## VERTEX AI AGENT ENGINE DEPLOYMENT

### Required endpoints checklist

```
GET  /api/agent/health          → health check — Vertex AI polls this
GET  /.well-known/agent.json    → A2A agent card discovery
POST /api/agent/actions/[name]  → ADK function tool endpoints
POST /api/agent/stream          → SSE streaming (if streaming enabled in agent card)
```

### Environment variables for Vertex AI deployment

```env
# ─── Google ADK + Vertex AI ───────────────────────────────────────
GOOGLE_AI_API_KEY=AIza...                         # Gemini API key
GOOGLE_CLOUD_PROJECT_ID=your-gcp-project          # GCP project ID
GOOGLE_CLOUD_REGION=us-central1                   # Vertex AI region
GOOGLE_IAP_AUDIENCE=/projects/{number}/apps/{id}  # IAP audience for JWT verification
GOOGLE_ALLOWED_SERVICE_ACCOUNTS=agent@project.iam.gserviceaccount.com
GEMINI_MODEL=gemini-2.0-flash                     # default Gemini model
VERTEX_AI_AGENT_ID=projects/.../agents/...        # Agent Engine agent ID (after deploy)
GOOGLE_APPLICATION_CREDENTIALS=/path/to/key.json  # service account key (local dev only)
                                                   # use Workload Identity in production
```

### vercel.json additions for ADK

```json
{
  "headers": [
    {
      "source": "/api/agent/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" }
      ]
    },
    {
      "source": "/.well-known/agent.json",
      "headers": [
        { "key": "Access-Control-Allow-Origin", "value": "https://adk.googleapis.com" },
        { "key": "Cache-Control", "value": "public, max-age=3600" }
      ]
    }
  ]
}
```

---

## ADK SAFETY & GUARDRAILS

ADK can send safety signals. Your endpoints must respect them.

```typescript
// lib/ai/adk/safety.ts

export type ADKSafetySignal = 'BLOCK' | 'WARN' | 'PASS';

interface ADKSafetyHeader {
  signal: ADKSafetySignal;
  reason?: string;
  categories?: string[];
}

export function parseADKSafetyHeader(req: Request): ADKSafetyHeader | null {
  const header = req.headers.get('x-adk-safety');
  if (!header) return null;
  try {
    return JSON.parse(Buffer.from(header, 'base64').toString('utf-8'));
  } catch {
    return null;
  }
}

// Call at the start of every agent endpoint
export function enforceADKSafety(req: Request): Response | null {
  const safety = parseADKSafetyHeader(req);
  if (!safety) return null;

  if (safety.signal === 'BLOCK') {
    return NextResponse.json(
      {
        error: 'Request blocked by safety policy',
        reason: safety.reason ?? 'Safety policy violation',
        categories: safety.categories,
      },
      { status: 451 } // 451 Unavailable For Legal Reasons — appropriate for policy blocks
    );
  }

  // WARN — log and proceed
  if (safety.signal === 'WARN') {
    adkLogger.warn('ADK safety warning on request', {
      reason: safety.reason,
      categories: safety.categories,
    });
  }

  return null; // proceed
}
```

---

## ADK PRISMA MODEL ADDITIONS

Add these fields to `AgentSession` for ADK-specific state:

```prisma
model AgentSession {
  // ... existing fields ...

  // ADK-specific additions
  adkSessionId   String?  @unique   // ADK session ID from x-adk-context
  adkUserState   Json?              // persisted user.* state from ADK
  adkAppState    Json?              // persisted app.* state from ADK
  adkAgentId     String?            // Vertex AI Agent ID that created this session

  @@index([adkSessionId])
}

// Per-org tool permission control
model OrgToolPermission {
  id             String   @id @default(cuid())
  organizationId String
  toolName       String
  enabled        Boolean  @default(true)
  updatedById    String
  updatedAt      DateTime @updatedAt
  createdAt      DateTime @default(now())

  @@unique([organizationId, toolName])
  @@index([organizationId])
}
```

---

## ADK TESTING

Google ADK provides a CLI for local testing. Structure your project to support it.

```bash
# Install ADK CLI
pip install google-adk

# Test your tools locally without deploying to Vertex AI
adk run --app_module lib.ai.adk.local_agent

# Run ADK web UI for interactive testing
adk web
```

### Local ADK test config

```python
# lib/ai/adk/local_agent.py
# Used by ADK CLI for local testing — not deployed to production

from google.adk.agents import Agent
from google.adk.tools import FunctionTool
import httpx

BASE_URL = "http://localhost:3000"
API_KEY = "your-dev-api-key"

def make_tool(action_name: str):
    """Creates an ADK FunctionTool that calls your Next.js endpoint."""
    def tool_fn(**kwargs):
        response = httpx.post(
            f"{BASE_URL}/api/agent/actions/{action_name}",
            json={"input": kwargs, "organization_id": "org_test"},
            headers={"Authorization": f"Bearer {API_KEY}"}
        )
        return response.json()
    tool_fn.__name__ = action_name
    return FunctionTool(func=tool_fn)

# Fetch tool declarations from your discovery endpoint
tool_declarations = httpx.get(f"{BASE_URL}/api/agent/tools").json()

root_agent = Agent(
    name=tool_declarations["appName"],
    model="gemini-2.0-flash",
    description="Proveli app agent for local testing",
    tools=[make_tool(t["name"]) for t in tool_declarations["tools"]],
)
```

---

## ADK CHECKLIST

```
Tool Schema:    All tools in TOOL_REGISTRY use snake_case names
                getADKToolDeclarations() returns valid OpenAPI 3.0
                /api/agent/tools discovery endpoint live

Auth:           GOOGLE_IAP_AUDIENCE set
                GOOGLE_ALLOWED_SERVICE_ACCOUNTS set
                verifyGoogleServiceAccount() used on all ADK endpoints
                Google service account created in GCP with correct IAM roles

Session State:  parseADKContext() called at start of every action endpoint
                syncADKUserState() persists user.* state to DB
                buildADKStateResponse() wraps all responses with state_delta
                AgentSession model has adkSessionId, adkUserState, adkAppState fields

A2A Protocol:   /.well-known/agent.json endpoint live and correct
                Agent card lists all tools as skills
                A2A callSubAgent() uses HMAC signing + API key auth

Safety:         enforceADKSafety() called at start of all agent endpoints
                BLOCK signals return 451 — never execute blocked requests
                WARN signals logged but allowed to proceed

Logging:        adkLogger used (not console.log) in all ADK-path code
                Logs output as structured JSON
                Log entries include agent_session_id, tool_name, organization_id

Deployment:     /api/agent/health endpoint returns 200 with correct schema
                /.well-known/agent.json CORS allows adk.googleapis.com
                VERTEX_AI_AGENT_ID set after first Vertex AI deployment
                Workload Identity used in production (not service account key file)

Testing:        ADK CLI installed and local_agent.py configured
                At least one tool tested end-to-end via adk web
                OrgToolPermission records seeded for test org
```
