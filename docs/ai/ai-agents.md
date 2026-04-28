# ai-agents.md — AI Agent Patterns Reference

> Load this file when building any AI-powered feature using Claude API, Gemini API, or integrating
> with the Google Agent Developer Kit (ADK).
> For ADK-specific patterns (Vertex AI, Agent Engine, A2A protocol), also read `docs/ai/adk.md`.

---

## OVERVIEW

Proveli apps are designed as AI agent-ready from day one. This means:

- **Apps expose tools** — every write operation is callable by an AI agent
- **Apps are auditable** — every AI action is logged with full context
- **Apps are safe** — high-risk AI actions require human approval
- **Apps are provider-agnostic** — Claude, Gemini, or ADK can call the same tools

Three AI providers are in the stack. Know when to use each:

| Provider | Use for |
|----------|---------|
| **Claude API** (Anthropic) | Complex reasoning, document analysis, nuanced writing, code generation |
| **Gemini API** (Google) | Multimodal (vision + text), large context windows, Google Workspace integration |
| **Google ADK + Agent Engine** | Orchestrating multi-step agent workflows, enterprise deployment on Vertex AI |

---

## FILE STRUCTURE

```
src/
  lib/
    ai/
      providers/
        claude.ts         ← Anthropic SDK client, retry logic, error handling
        gemini.ts         ← Google Generative AI client
        index.ts          ← getAIProvider() factory, AIProvider interface
      tools/
        registry.ts       ← master tool registry — all apps import from here
        executor.ts       ← runs tool calls, validates args, logs results
        types.ts          ← shared Tool, ToolCall, ToolResult types
      context/
        builder.ts        ← assembles context for a given AI task
        chunker.ts        ← splits large datasets for token limits
        formatter.ts      ← formats DB records into AI-readable text
      agent-runner.ts     ← orchestrates multi-step agent workflows
      human-approval.ts   ← creates / resolves human-in-the-loop approvals
      usage-tracker.ts    ← logs token usage per request for cost tracking
      streaming.ts        ← SSE helpers for streaming AI responses

  app/
    api/
      agent/
        actions/
          [action]/
            route.ts      ← agent-callable action endpoints
        stream/
          route.ts        ← SSE streaming for real-time AI output
        status/
          [jobId]/
            route.ts      ← poll long-running AI job status
        health/
          route.ts        ← health check (required for Vertex AI Agent Engine)
    (admin)/
      agent-activity/
        page.tsx          ← audit log of all AI actions — REQUIRED for AI apps
      ai-usage/
        page.tsx          ← token usage and cost tracking
    (dashboard)/
      approvals/
        page.tsx          ← human-in-the-loop approval queue
```

---

## PROVIDER ABSTRACTION LAYER

Never call Claude or Gemini SDKs directly in business logic. Always go through the provider interface. This lets you swap providers, A/B test, or fall back without touching any feature code.

### Interface

```typescript
// lib/ai/providers/index.ts
import { z } from 'zod';

export interface AIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AITool {
  name: string;
  description: string;
  parameters: z.ZodObject<any>; // Zod schema — converted to JSON Schema per provider
}

export interface AIToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface AIResponse {
  content: string | null;
  toolCalls: AIToolCall[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  model: string;
  finishReason: 'stop' | 'tool_use' | 'max_tokens' | 'error';
}

export interface AIProvider {
  complete(params: {
    messages: AIMessage[];
    tools?: AITool[];
    system?: string;
    maxTokens?: number;
    temperature?: number;
  }): Promise<AIResponse>;

  stream(params: {
    messages: AIMessage[];
    system?: string;
    maxTokens?: number;
  }): AsyncIterable<string>;
}

export type AIProviderName = 'claude' | 'gemini';

export function getAIProvider(name?: AIProviderName): AIProvider {
  const provider = name ?? (process.env.AI_DEFAULT_PROVIDER as AIProviderName) ?? 'claude';

  switch (provider) {
    case 'claude':  return new ClaudeProvider();
    case 'gemini':  return new GeminiProvider();
    default:        return new ClaudeProvider(); // safe fallback
  }
}
```

### Claude Provider

```typescript
// lib/ai/providers/claude.ts
import Anthropic from '@anthropic-ai/sdk';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { AIProvider, AIMessage, AITool, AIResponse } from './index';

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
});

export class ClaudeProvider implements AIProvider {
  async complete({ messages, tools, system, maxTokens = 1024, temperature = 0 }): Promise<AIResponse> {
    const claudeTools = tools?.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: zodToJsonSchema(t.parameters) as Anthropic.Tool['input_schema'],
    }));

    const response = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-4-5',
      max_tokens: maxTokens,
      temperature,
      system,
      messages: messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
      tools: claudeTools,
    });

    const toolCalls = response.content
      .filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      .map(b => ({ id: b.id, name: b.name, arguments: b.input as Record<string, unknown> }));

    const textContent = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map(b => b.text)
      .join('');

    return {
      content: textContent || null,
      toolCalls,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        totalTokens: response.usage.input_tokens + response.usage.output_tokens,
      },
      model: response.model,
      finishReason: response.stop_reason === 'tool_use' ? 'tool_use'
        : response.stop_reason === 'max_tokens' ? 'max_tokens' : 'stop',
    };
  }

  async *stream({ messages, system, maxTokens = 1024 }): AsyncIterable<string> {
    const stream = client.messages.stream({
      model: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-4-5',
      max_tokens: maxTokens,
      system,
      messages: messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield event.delta.text;
      }
    }
  }
}
```

### Gemini Provider

```typescript
// lib/ai/providers/gemini.ts
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { AIProvider, AIMessage, AITool, AIResponse } from './index';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY!);

export class GeminiProvider implements AIProvider {
  async complete({ messages, tools, system, maxTokens = 1024, temperature = 0 }): Promise<AIResponse> {
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
      systemInstruction: system,
      tools: tools?.length ? [{
        functionDeclarations: tools.map(t => ({
          name: t.name,
          description: t.description,
          parameters: zodToJsonSchema(t.parameters) as any,
        })),
      }] : undefined,
      generationConfig: { maxOutputTokens: maxTokens, temperature },
    });

    // Convert to Gemini history format
    const history = messages.slice(0, -1).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    const lastMessage = messages[messages.length - 1]!;

    const chat = model.startChat({ history });
    const result = await chat.sendMessage(lastMessage.content);
    const response = result.response;

    const toolCalls = response.functionCalls()?.map(fc => ({
      id: crypto.randomUUID(),
      name: fc.name,
      arguments: fc.args as Record<string, unknown>,
    })) ?? [];

    return {
      content: response.text() || null,
      toolCalls,
      usage: {
        inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: response.usageMetadata?.totalTokenCount ?? 0,
      },
      model: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
      finishReason: toolCalls.length > 0 ? 'tool_use' : 'stop',
    };
  }

  async *stream({ messages, system, maxTokens = 1024 }): AsyncIterable<string> {
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
      systemInstruction: system,
      generationConfig: { maxOutputTokens: maxTokens },
    });

    const history = messages.slice(0, -1).map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    const lastMessage = messages[messages.length - 1]!;

    const chat = model.startChat({ history });
    const result = await chat.sendMessageStream(lastMessage.content);

    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) yield text;
    }
  }
}
```

---

## TOOL REGISTRY

Define all app tools once. Same definitions are used for Claude, Gemini, and ADK.

```typescript
// lib/ai/tools/types.ts
import { z } from 'zod';

export interface Tool<TInput extends z.ZodObject<any> = z.ZodObject<any>> {
  name: string;                          // snake_case — consistent across providers
  description: string;                   // clear, specific — LLMs use this to decide when to call
  parameters: TInput;                    // Zod schema — auto-converted to JSON Schema
  riskLevel: 'low' | 'medium' | 'high'; // determines human-in-the-loop requirement
  requiresAuth: boolean;                 // if true, delegated user context is required
  execute: (
    args: z.infer<TInput>,
    context: ToolExecutionContext
  ) => Promise<ToolResult>;
}

export interface ToolExecutionContext {
  userId: string;           // user the agent is acting on behalf of
  organizationId: string;   // org scope
  agentSessionId: string;   // ties all actions in one agent run together
  dryRun: boolean;          // if true, validate but don't commit
  requestId: string;        // for tracing
}

export interface ToolResult {
  success: boolean;
  data?: unknown;           // returned to the agent for reasoning
  error?: string;           // safe error message if failed
  requiresApproval?: boolean; // true if human must confirm before executing
  approvalId?: string;      // ID of the pending approval record
}
```

```typescript
// lib/ai/tools/registry.ts
// Import and export all tools for this app.
// Claude Code: when building a new feature, add its tools here.

import type { Tool } from './types';

// Example tool — replace with app-specific tools
const getInventoryLevel: Tool = {
  name: 'get_inventory_level',
  description: 'Get the current inventory quantity for a product at a specific location.',
  parameters: z.object({
    productId: z.string().describe('The product ID to check'),
    locationId: z.string().describe('The location/warehouse ID'),
  }),
  riskLevel: 'low',      // read-only — no approval needed
  requiresAuth: true,
  execute: async (args, ctx) => {
    const item = await prisma.inventoryItem.findFirst({
      where: {
        productId: args.productId,
        locationId: args.locationId,
        organizationId: ctx.organizationId, // always scope to org
      },
      select: { quantity: true, updatedAt: true },
    });
    if (!item) return { success: false, error: 'Product not found at this location' };
    return { success: true, data: { quantity: item.quantity, lastUpdated: item.updatedAt } };
  },
};

const createTransfer: Tool = {
  name: 'create_transfer',
  description: 'Create an inventory transfer request between two locations.',
  parameters: z.object({
    productId: z.string(),
    fromLocationId: z.string(),
    toLocationId: z.string(),
    quantity: z.number().positive(),
    reason: z.string().describe('Business reason for this transfer'),
  }),
  riskLevel: 'high',     // write operation — requires human approval
  requiresAuth: true,
  execute: async (args, ctx) => {
    if (ctx.dryRun) {
      // Validate without committing
      const stock = await prisma.inventoryItem.findFirst({
        where: { productId: args.productId, locationId: args.fromLocationId, organizationId: ctx.organizationId },
      });
      if (!stock || stock.quantity < args.quantity) {
        return { success: false, error: 'Insufficient stock for this transfer' };
      }
      return { success: true, data: { dryRun: true, wouldTransfer: args.quantity } };
    }
    // Real execution handled by agent-runner after human approval
    return { success: true, data: { pending: true } };
  },
};

// Master registry — add all tools here
export const TOOL_REGISTRY: Tool[] = [
  getInventoryLevel,
  createTransfer,
  // add more tools...
];

// Convert to AITool format for provider calls
export function getProviderTools(): AITool[] {
  return TOOL_REGISTRY.map(t => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}

// Get tool by name for execution
export function getTool(name: string): Tool | undefined {
  return TOOL_REGISTRY.find(t => t.name === name);
}
```

---

## TOOL EXECUTOR

Runs tool calls from AI responses. Handles auth, logging, dry-run, and approvals.

```typescript
// lib/ai/tools/executor.ts
import { getTool } from './registry';
import type { ToolExecutionContext, ToolResult } from './types';
import type { AIToolCall } from '../providers';
import { prisma } from '@/lib/prisma';
import { logError } from '@/lib/log-error';

export async function executeToolCall(
  toolCall: AIToolCall,
  context: ToolExecutionContext
): Promise<ToolResult> {
  const tool = getTool(toolCall.name);

  if (!tool) {
    return { success: false, error: `Unknown tool: ${toolCall.name}` };
  }

  // Validate arguments against schema
  const parsed = tool.parameters.safeParse(toolCall.arguments);
  if (!parsed.success) {
    return { success: false, error: `Invalid arguments: ${parsed.error.message}` };
  }

  // High-risk tools require approval unless it's a dry run
  if (tool.riskLevel === 'high' && !context.dryRun) {
    const approval = await createApprovalRequest({
      toolName: toolCall.name,
      toolArgs: parsed.data,
      context,
    });
    return {
      success: true,
      requiresApproval: true,
      approvalId: approval.id,
      data: { message: 'This action requires human approval before executing.' },
    };
  }

  const startedAt = Date.now();
  let result: ToolResult;

  try {
    result = await tool.execute(parsed.data, context);
  } catch (error) {
    await logError(error, { url: `tool:${toolCall.name}`, metadata: { context } });
    result = { success: false, error: 'Tool execution failed' };
  }

  // Log every tool execution
  if (!context.dryRun) {
    await prisma.agentActionLog.create({
      data: {
        agentSessionId: context.agentSessionId,
        organizationId: context.organizationId,
        userId: context.userId,
        toolName: toolCall.name,
        toolCallId: toolCall.id,
        arguments: parsed.data,
        result: result as any,
        success: result.success,
        durationMs: Date.now() - startedAt,
        riskLevel: tool.riskLevel,
      },
    }).catch(() => {}); // non-critical, never fail the tool call
  }

  return result;
}

async function createApprovalRequest(params: {
  toolName: string;
  toolArgs: Record<string, unknown>;
  context: ToolExecutionContext;
}) {
  return prisma.agentApproval.create({
    data: {
      agentSessionId: params.context.agentSessionId,
      organizationId: params.context.organizationId,
      requestedById: params.context.userId,
      toolName: params.toolName,
      toolArguments: params.toolArgs,
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h to approve
    },
  });
}
```

---

## AGENT RUNNER

Orchestrates multi-step agent loops — handles tool calls, feeds results back, loops until done.

```typescript
// lib/ai/agent-runner.ts
import { getAIProvider } from './providers';
import { getProviderTools } from './tools/registry';
import { executeToolCall } from './tools/executor';
import { trackUsage } from './usage-tracker';
import type { AIMessage, AIProviderName } from './providers';
import type { ToolExecutionContext } from './tools/types';

interface RunAgentParams {
  systemPrompt: string;
  userMessage: string;
  context: ToolExecutionContext;
  provider?: AIProviderName;
  maxIterations?: number;   // safety limit — prevents infinite tool loops
  onToolCall?: (name: string, args: unknown) => void;  // for UI streaming
  onText?: (text: string) => void;
}

interface AgentRunResult {
  finalResponse: string;
  toolCallCount: number;
  totalTokens: number;
  requiresApproval: boolean;
  approvalIds: string[];
}

export async function runAgent({
  systemPrompt,
  userMessage,
  context,
  provider,
  maxIterations = 10,
  onToolCall,
  onText,
}: RunAgentParams): Promise<AgentRunResult> {
  const ai = getAIProvider(provider);
  const tools = getProviderTools();

  const messages: AIMessage[] = [
    { role: 'user', content: userMessage },
  ];

  let iterations = 0;
  let totalTokens = 0;
  let requiresApproval = false;
  const approvalIds: string[] = [];

  while (iterations < maxIterations) {
    iterations++;

    const response = await ai.complete({
      messages,
      tools,
      system: systemPrompt,
      maxTokens: 2048,
      temperature: 0,
    });

    totalTokens += response.usage.totalTokens;

    // Track usage for cost monitoring
    await trackUsage({
      provider: provider ?? 'claude',
      model: response.model,
      inputTokens: response.usage.inputTokens,
      outputTokens: response.usage.outputTokens,
      organizationId: context.organizationId,
      userId: context.userId,
      agentSessionId: context.agentSessionId,
      feature: 'agent-runner',
    });

    // No tool calls → agent is done
    if (response.finishReason === 'stop' || response.toolCalls.length === 0) {
      if (response.content) onText?.(response.content);
      return {
        finalResponse: response.content ?? '',
        toolCallCount: iterations - 1,
        totalTokens,
        requiresApproval,
        approvalIds,
      };
    }

    // Add assistant response to history
    messages.push({ role: 'assistant', content: response.content ?? '' });

    // Execute each tool call
    const toolResults: string[] = [];

    for (const toolCall of response.toolCalls) {
      onToolCall?.(toolCall.name, toolCall.arguments);

      const result = await executeToolCall(toolCall, context);

      if (result.requiresApproval && result.approvalId) {
        requiresApproval = true;
        approvalIds.push(result.approvalId);
      }

      toolResults.push(
        `Tool: ${toolCall.name}\nResult: ${JSON.stringify(result.data ?? result.error)}`
      );
    }

    // Feed tool results back to agent
    messages.push({
      role: 'user',
      content: toolResults.join('\n\n'),
    });
  }

  // Hit max iterations — safety stop
  return {
    finalResponse: 'Agent reached maximum iterations. Please try a more specific request.',
    toolCallCount: maxIterations,
    totalTokens,
    requiresApproval,
    approvalIds,
  };
}
```

---

## AGENT-CALLABLE API ENDPOINTS

Agent endpoints are separate from user-facing APIs. They have stricter validation and full audit logging.

```typescript
// app/api/agent/actions/[action]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateService } from '@/lib/internal-auth';
import { getTool } from '@/lib/ai/tools/registry';
import { executeToolCall } from '@/lib/ai/tools/executor';
import { generateRequestId } from '@/lib/request-id';
import { prisma } from '@/lib/prisma';

const ActionSchema = z.object({
  arguments: z.record(z.unknown()),
  context: z.object({
    userId: z.string(),
    organizationId: z.string(),
    agentSessionId: z.string(),
  }),
  idempotencyKey: z.string(),   // REQUIRED — agents retry, must be safe
  dryRun: z.boolean().default(false),
});

export async function POST(
  req: NextRequest,
  { params }: { params: { action: string } }
) {
  const requestId = req.headers.get('x-request-id') ?? generateRequestId();

  // 1. Authenticate caller (ADK agent or internal service)
  const auth = await authenticateService(req, `execute:${params.action}`);
  if ('error' in auth) return auth.error;

  // 2. Parse and validate
  const body = await req.json();
  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid request', issues: parsed.error.issues, requestId },
      { status: 400 }
    );
  }

  // 3. Idempotency check — if already executed, return cached result
  const existing = await prisma.agentActionLog.findFirst({
    where: { idempotencyKey: parsed.data.idempotencyKey },
    select: { result: true, success: true },
  });
  if (existing) {
    return NextResponse.json({ ...existing, cached: true, requestId });
  }

  // 4. Find the tool
  const tool = getTool(params.action);
  if (!tool) {
    return NextResponse.json({ error: `Unknown action: ${params.action}`, requestId }, { status: 404 });
  }

  // 5. Execute
  const result = await executeToolCall(
    { id: requestId, name: params.action, arguments: parsed.data.arguments },
    {
      ...parsed.data.context,
      dryRun: parsed.data.dryRun,
      requestId,
    }
  );

  return NextResponse.json(
    { ...result, requestId },
    {
      status: result.success ? 200 : 422,
      headers: { 'X-Request-ID': requestId },
    }
  );
}
```

---

## STREAMING ENDPOINT (SSE)

```typescript
// app/api/agent/stream/route.ts
import { NextRequest } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getAIProvider } from '@/lib/ai/providers';
import { generateRequestId } from '@/lib/request-id';

export const maxDuration = 60; // streaming responses can be longer

export async function POST(req: NextRequest) {
  const { userId, orgId } = await auth();
  if (!userId) return new Response('Unauthorized', { status: 401 });

  const { message, sessionId } = await req.json();
  const requestId = generateRequestId();
  const ai = getAIProvider();

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of ai.stream({
          messages: [{ role: 'user', content: message }],
          system: 'You are a helpful assistant for the Proveli platform.',
          maxTokens: 1024,
        })) {
          // SSE format: data: {chunk}\n\n
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: chunk })}\n\n`));
        }
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true, requestId })}\n\n`));
      } catch (error) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'Stream failed' })}\n\n`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Request-ID': requestId,
    },
  });
}
```

---

## HEALTH CHECK ENDPOINT

Required for Vertex AI Agent Engine deployment. Also useful for general monitoring.

```typescript
// app/api/agent/health/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  const checks = {
    status: 'ok' as 'ok' | 'degraded' | 'down',
    timestamp: new Date().toISOString(),
    version: process.env.NEXT_PUBLIC_APP_VERSION ?? '1.0.0',
    checks: {
      database: 'ok' as 'ok' | 'error',
      ai: 'ok' as 'ok' | 'error',
    },
  };

  // DB check
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    checks.checks.database = 'error';
    checks.status = 'degraded';
  }

  // AI provider check (lightweight — just verify key exists)
  if (!process.env.ANTHROPIC_API_KEY && !process.env.GOOGLE_AI_API_KEY) {
    checks.checks.ai = 'error';
    checks.status = 'degraded';
  }

  return NextResponse.json(checks, {
    status: checks.status === 'down' ? 503 : 200,
  });
}
```

---

## HUMAN-IN-THE-LOOP

```typescript
// lib/ai/human-approval.ts
import { prisma } from '@/lib/prisma';

export async function resolveApproval(
  approvalId: string,
  decision: 'approved' | 'rejected',
  reviewerId: string,
  reviewerNote?: string
): Promise<{ executed: boolean; result?: unknown }> {
  const approval = await prisma.agentApproval.findUniqueOrThrow({
    where: { id: approvalId },
  });

  if (approval.status !== 'PENDING') {
    throw new Error(`Approval ${approvalId} is already ${approval.status}`);
  }

  if (approval.expiresAt < new Date()) {
    await prisma.agentApproval.update({
      where: { id: approvalId },
      data: { status: 'EXPIRED' },
    });
    throw new Error('Approval request has expired');
  }

  await prisma.agentApproval.update({
    where: { id: approvalId },
    data: { status: decision === 'approved' ? 'APPROVED' : 'REJECTED', reviewerId, reviewerNote, reviewedAt: new Date() },
  });

  if (decision === 'rejected') return { executed: false };

  // Execute the approved action
  const { executeToolCall } = await import('./tools/executor');
  const result = await executeToolCall(
    { id: approvalId, name: approval.toolName, arguments: approval.toolArguments as Record<string, unknown> },
    {
      userId: approval.requestedById,
      organizationId: approval.organizationId,
      agentSessionId: approval.agentSessionId,
      dryRun: false,
      requestId: approvalId,
    }
  );

  return { executed: true, result };
}
```

---

## CONTEXT BUILDER

Assembles the right data to send to the AI — avoids over-fetching or hitting token limits.

```typescript
// lib/ai/context/builder.ts
interface ContextBuilderOptions {
  organizationId: string;
  maxTokens?: number;       // budget for context — default 4000 tokens
  includeSchema?: boolean;  // include field descriptions for the AI
}

// Rough token estimation — 1 token ≈ 4 chars
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export async function buildInventoryContext(
  opts: ContextBuilderOptions
): Promise<string> {
  const budget = opts.maxTokens ?? 4000;
  const parts: string[] = [];

  // Most recent inventory counts — highest signal
  const recentCounts = await prisma.inventoryCount.findMany({
    where: { organizationId: opts.organizationId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { productName: true, quantity: true, location: true, countedAt: true },
    cacheStrategy: { ttl: 60 },
  });

  const countText = recentCounts
    .map(c => `${c.productName} @ ${c.location}: ${c.quantity} units (${c.countedAt.toDateString()})`)
    .join('\n');

  if (estimateTokens(countText) < budget * 0.7) {
    parts.push(`## Recent Inventory Counts\n${countText}`);
  }

  return parts.join('\n\n');
}
```

---

## USAGE TRACKING

```typescript
// lib/ai/usage-tracker.ts
import { prisma } from '@/lib/prisma';

interface TrackUsageParams {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  organizationId: string;
  userId: string;
  agentSessionId?: string;
  feature: string;          // e.g. 'agent-runner', 'document-analysis'
}

export async function trackUsage(params: TrackUsageParams): Promise<void> {
  // Fire and forget — never let usage tracking fail a request
  prisma.aiUsageLog.create({
    data: {
      ...params,
      totalTokens: params.inputTokens + params.outputTokens,
      // Approximate cost — update rates per provider pricing page
      estimatedCostUsd: calculateCost(params),
    },
  }).catch(() => {});
}

function calculateCost(params: TrackUsageParams): number {
  // Approximate rates — update when providers change pricing
  const rates: Record<string, { input: number; output: number }> = {
    'claude-sonnet-4-5':    { input: 0.000003,  output: 0.000015 },
    'gemini-2.0-flash':     { input: 0.00000015, output: 0.0000006 },
  };
  const rate = rates[params.model] ?? { input: 0.000003, output: 0.000015 };
  return (params.inputTokens * rate.input) + (params.outputTokens * rate.output);
}
```

---

## PRISMA MODELS

Add these to `schema.prisma` for any app with AI features:

```prisma
model AgentSession {
  id             String    @id @default(cuid())
  organizationId String
  userId         String
  provider       String    // 'claude' | 'gemini' | 'adk'
  status         AgentSessionStatus @default(ACTIVE)
  systemPrompt   String?
  metadata       Json?
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt

  actions        AgentActionLog[]
  approvals      AgentApproval[]

  @@index([organizationId, createdAt(sort: Desc)])
  @@index([userId, createdAt(sort: Desc)])
}

model AgentActionLog {
  id             String   @id @default(cuid())
  agentSessionId String
  organizationId String
  userId         String
  toolName       String
  toolCallId     String
  idempotencyKey String?  @unique
  arguments      Json
  result         Json?
  success        Boolean
  durationMs     Int
  riskLevel      String   // 'low' | 'medium' | 'high'
  createdAt      DateTime @default(now())

  session        AgentSession @relation(fields: [agentSessionId], references: [id])

  @@index([agentSessionId])
  @@index([organizationId, createdAt(sort: Desc)])
  @@index([toolName, createdAt(sort: Desc)])
  @@index([idempotencyKey])
}

model AgentApproval {
  id             String         @id @default(cuid())
  agentSessionId String
  organizationId String
  requestedById  String
  toolName       String
  toolArguments  Json
  status         ApprovalStatus @default(PENDING)
  reviewerId     String?
  reviewerNote   String?
  reviewedAt     DateTime?
  expiresAt      DateTime
  createdAt      DateTime       @default(now())

  session        AgentSession @relation(fields: [agentSessionId], references: [id])

  @@index([organizationId, status, createdAt(sort: Desc)])
  @@index([requestedById, status])
}

model AIUsageLog {
  id             String   @id @default(cuid())
  organizationId String
  userId         String
  agentSessionId String?
  provider       String
  model          String
  feature        String
  inputTokens    Int
  outputTokens   Int
  totalTokens    Int
  estimatedCostUsd Float
  createdAt      DateTime @default(now())

  @@index([organizationId, createdAt(sort: Desc)])
  @@index([organizationId, feature, createdAt(sort: Desc)])
}

enum AgentSessionStatus { ACTIVE COMPLETED FAILED }
enum ApprovalStatus     { PENDING APPROVED REJECTED EXPIRED }
```

---

## AI-READY CHECKLIST

For any app that enables AI features:

```
Schema:       AgentSession, AgentActionLog, AgentApproval, AIUsageLog models added
              All models properly indexed

Providers:    ANTHROPIC_API_KEY and/or GOOGLE_AI_API_KEY in env
              getAIProvider() factory wired up
              At least one provider tested end-to-end

Tools:        TOOL_REGISTRY populated with app-specific tools
              Risk levels set correctly (low/medium/high)
              All tools scoped to organizationId

Security:     Agent endpoints under /api/agent/ — authenticated with service API key
              Idempotency key required on all write-action endpoints
              High-risk tools route through AgentApproval — never auto-execute

Observability: trackUsage() called after every AI completion
               executeToolCall() logs to AgentActionLog
               /admin/agent-activity page implemented
               /admin/ai-usage page implemented
               /api/agent/health endpoint live

Human-in-loop: /dashboard/approvals page built for medium/high risk actions
               Approval expiry handled (24h default)
               Approval email notification sent via Resend
```
