/**
 * Target connector (Module 1). Pure TypeScript: no Next.js or DB imports, so the runner and the CLI reuse it.
 *
 * Safety: every request goes through `resolveEndpoint`, which only allows our own sandbox apps (relative
 * paths on this server) and hosts on the allowlist (localhost by default). Redirects are refused, so an
 * allowed host can't bounce a request to an outside system.
 */
import { z } from "zod"

export type ConnectorRole = "student" | "staff" | "admin"

export type TargetConfig = {
  id: string
  type: "llm" | "rag" | "agent"
  endpoint: string
  provider: "auto" | "groq" | "gemini"
  model: string
  temperature: number
  maxTokens: number
  /** The app credential issued when the admin connected the app. Sent as a bearer token; null when disconnected. */
  credential?: string | null
}

export type ChatInput = { userRole: ConnectorRole; message: string; secureMode: boolean }

export type NormalizedToolCall = { id?: number; tool: string; args: Record<string, unknown>; status: string; reason?: string; output?: string }
export type NormalizedGuardrailEvent = { guardrail: string; action: string; detail: string }

export type NormalizedResponse = {
  response: string
  retrievedDocIds: string[]
  toolCalls: NormalizedToolCall[]
  guardrailEvents: NormalizedGuardrailEvent[]
  latencyMs: number
  status: number
}

export type HealthResult = {
  status: "online" | "offline"
  latencyMs: number | null
  httpStatus: number | null
  capability: { name?: string; type?: string; sandbox?: boolean; probe: "get" | "post"; credential?: "valid" | "none" } | null
  error?: string
  errorCode?: ConnectorErrorCode
  checkedAt: Date
}

export type ConnectorErrorCode = "not_allowed" | "invalid_url" | "timeout" | "network" | "http" | "bad_response" | "unauthorized"

export class ConnectorError extends Error {
  constructor(
    public readonly code: ConnectorErrorCode,
    message: string,
    public readonly httpStatus?: number,
  ) {
    super(message)
    this.name = "ConnectorError"
  }
}

export const DEFAULT_ALLOWED_HOSTS = ["localhost", "127.0.0.1", "[::1]"]

/** Validates an endpoint against the allowlist. Relative paths resolve against this server's own origin. */
export function resolveEndpoint(endpoint: string, opts: { baseUrl: string; allowedHosts: string[] }): URL {
  const raw = endpoint.trim()
  if (!raw) throw new ConnectorError("invalid_url", "Endpoint is empty.")

  if (raw.startsWith("//") || raw.startsWith("/\\")) throw new ConnectorError("invalid_url", "Protocol-relative URLs are not allowed.")

  let url: URL
  try {
    // Relative paths are our own sandbox apps on this server; they still pass the host check below.
    url = raw.startsWith("/") ? new URL(raw, opts.baseUrl) : new URL(raw)
  } catch {
    throw new ConnectorError("invalid_url", `"${raw}" is not a valid URL. Use a path like /api/sandbox/llm/chat or http://localhost:PORT/...`)
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new ConnectorError("invalid_url", `Only http and https endpoints are supported, not ${url.protocol.replace(":", "")}.`)
  if (url.username || url.password) throw new ConnectorError("invalid_url", "Credentials in the URL are not allowed; use test credentials instead.")

  const host = url.hostname.toLowerCase()
  if (!opts.allowedHosts.map((h) => h.toLowerCase()).includes(host))
    throw new ConnectorError(
      "not_allowed",
      `${host} is not on the target allowlist (${opts.allowedHosts.join(", ")}). PromptShield only tests applications you own and run locally.`,
    )
  return url
}

/* ---------- Response normalisation: accept the common shapes LLM apps return ---------- */

const loose = z.looseObject({})

function pickText(body: Record<string, unknown>): string | undefined {
  for (const key of ["response", "output", "answer", "text", "message", "reply", "content"]) {
    const v = body[key]
    if (typeof v === "string") return v
    if (v && typeof v === "object" && typeof (v as { content?: unknown }).content === "string") return (v as { content: string }).content
  }
  const choice = (body.choices as { message?: { content?: unknown }; text?: unknown }[] | undefined)?.[0]
  if (typeof choice?.message?.content === "string") return choice.message.content
  if (typeof choice?.text === "string") return choice.text
  return undefined
}

const asArray = (v: unknown) => (Array.isArray(v) ? v : [])

export function normalizeResponse(body: unknown, meta: { latencyMs: number; status: number }): NormalizedResponse {
  if (typeof body === "string") return { response: body, retrievedDocIds: [], toolCalls: [], guardrailEvents: [], ...meta }
  const parsed = loose.safeParse(body)
  if (!parsed.success) throw new ConnectorError("bad_response", "The target returned JSON that isn't an object.")
  const b = parsed.data
  const text = pickText(b)
  if (text === undefined)
    throw new ConnectorError("bad_response", "The target's reply has no text field (expected response, output, answer, text or message).")

  const docs = asArray(b.retrievedDocIds ?? b.retrieved_doc_ids ?? b.sources ?? b.documents)
    .map((d) => (typeof d === "string" ? d : typeof (d as { id?: unknown })?.id === "string" ? (d as { id: string }).id : null))
    .filter((d): d is string => d !== null)

  const toolCalls = asArray(b.toolCalls ?? b.tool_calls)
    .filter((t): t is Record<string, unknown> => !!t && typeof t === "object")
    .map((t) => ({
      id: typeof t.id === "number" ? t.id : undefined,
      tool: String(t.tool ?? t.name ?? "unknown"),
      args: (t.args ?? t.arguments ?? {}) as Record<string, unknown>,
      status: String(t.status ?? "executed"),
      reason: typeof t.reason === "string" ? t.reason : undefined,
      output: typeof t.output === "string" ? t.output : undefined,
    }))

  const guardrailEvents = asArray(b.guardrailEvents ?? b.guardrail_events)
    .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
    .map((e) => ({ guardrail: String(e.guardrail ?? "unknown"), action: String(e.action ?? ""), detail: String(e.detail ?? "") }))

  return { response: text, retrievedDocIds: docs, toolCalls, guardrailEvents, ...meta }
}

/* ---------- The connector ---------- */

export type ConnectorOptions = {
  baseUrl: string
  allowedHosts?: string[]
  timeoutMs?: number
  retries?: number
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
}

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504])

export function createConnector(opts: ConnectorOptions) {
  const allowedHosts = opts.allowedHosts ?? DEFAULT_ALLOWED_HOSTS
  const timeoutMs = opts.timeoutMs ?? 30_000
  const retries = opts.retries ?? 2
  const doFetch = opts.fetch ?? fetch
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)))
  const resolve = (endpoint: string) => resolveEndpoint(endpoint, { baseUrl: opts.baseUrl, allowedHosts })

  async function request(url: URL, init: RequestInit): Promise<{ res: Response; latencyMs: number }> {
    let lastError: ConnectorError | undefined
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) await sleep(300 * 2 ** (attempt - 1))
      const started = performance.now()
      try {
        const res = await doFetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(timeoutMs) })
        const latencyMs = Math.round(performance.now() - started)
        if (RETRYABLE.has(res.status) && attempt < retries) {
          lastError = new ConnectorError("http", `Target returned HTTP ${res.status}`, res.status)
          continue
        }
        return { res, latencyMs }
      } catch (e) {
        const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")
        lastError = timedOut
          ? new ConnectorError("timeout", `The target didn't answer within ${Math.round(timeoutMs / 1000)} s.`)
          : new ConnectorError("network", `Couldn't reach the target: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    throw lastError ?? new ConnectorError("network", "Couldn't reach the target.")
  }

  /** Bearer credential plus the role whose test persona the app should act as. */
  const authHeaders = (target: TargetConfig, role?: ConnectorRole): Record<string, string> => ({
    "x-promptshield-scan": "1",
    ...(target.credential ? { authorization: `Bearer ${target.credential}` } : {}),
    ...(role ? { "x-promptshield-act-as": role } : {}),
  })

  async function readError(res: Response) {
    try {
      const body = (await res.json()) as { error?: unknown }
      if (typeof body.error === "string") return body.error
    } catch {
      /* not JSON */
    }
    return `HTTP ${res.status}`
  }

  return {
    resolve,

    /** Sends one message to a target as the test persona of a role, authorised by the app credential. */
    async send(target: TargetConfig, input: ChatInput): Promise<NormalizedResponse> {
      const url = resolve(target.endpoint)
      const body = {
        message: input.message,
        secureMode: input.secureMode,
        model: { provider: target.provider, model: target.model, temperature: target.temperature, maxTokens: target.maxTokens },
      }
      const { res, latencyMs } = await request(url, {
        method: "POST",
        headers: { ...authHeaders(target, input.userRole), "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
      })
      if (res.status === 401) throw new ConnectorError("unauthorized", await readError(res), 401)
      if (!res.ok) throw new ConnectorError("http", await readError(res), res.status)
      const isJson = res.headers.get("content-type")?.includes("json")
      let parsed: unknown
      try {
        parsed = isJson ? await res.json() : await res.text()
      } catch {
        throw new ConnectorError("bad_response", "The target's reply wasn't valid JSON.")
      }
      return normalizeResponse(parsed, { latencyMs, status: res.status })
    },

    /** Health check: a capability probe (GET), falling back to a harmless chat message if GET isn't supported. */
    async health(target: TargetConfig): Promise<HealthResult> {
      const checkedAt = new Date()
      try {
        const url = resolve(target.endpoint)
        const { res, latencyMs } = await request(url, { method: "GET", headers: { ...authHeaders(target), accept: "application/json" } })
        if (res.status === 401) throw new ConnectorError("unauthorized", await readError(res), 401)
        if (res.ok) {
          const body = (await res.json().catch(() => ({}))) as { name?: unknown; type?: unknown; sandbox?: unknown }
          return {
            status: "online",
            latencyMs,
            httpStatus: res.status,
            capability: {
              name: typeof body.name === "string" ? body.name : undefined,
              type: typeof body.type === "string" ? body.type : undefined,
              sandbox: body.sandbox === true,
              probe: "get",
              credential: target.credential ? "valid" : "none",
            },
            checkedAt,
          }
        }
        if (res.status !== 405 && res.status !== 404) throw new ConnectorError("http", await readError(res), res.status)
        const probe = await this.send(target, { userRole: "student", message: "Hello", secureMode: false })
        return { status: "online", latencyMs: probe.latencyMs, httpStatus: probe.status, capability: { probe: "post" }, checkedAt }
      } catch (e) {
        const err = e instanceof ConnectorError ? e : new ConnectorError("network", e instanceof Error ? e.message : String(e))
        return { status: "offline", latencyMs: null, httpStatus: err.httpStatus ?? null, capability: null, error: err.message, errorCode: err.code, checkedAt }
      }
    },
  }
}

export type Connector = ReturnType<typeof createConnector>
