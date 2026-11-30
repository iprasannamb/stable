import { describe, expect, it, vi } from "vitest"
import { ConnectorError, createConnector, normalizeResponse, resolveEndpoint, type TargetConfig } from "./connector"

const allow = { baseUrl: "http://localhost:3000", allowedHosts: ["localhost", "127.0.0.1"] }

const target: TargetConfig = {
  id: "t",
  type: "llm",
  endpoint: "/api/sandbox/llm/chat",
  provider: "gemini",
  model: "gemini-3.5-flash",
  temperature: 0,
  maxTokens: 256,
  credential: "psk_test_abc",
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
const noSleep = async () => {}

describe("resolveEndpoint (allowlist)", () => {
  it("resolves sandbox paths against this server", () => {
    expect(resolveEndpoint("/api/sandbox/rag/chat", allow).href).toBe("http://localhost:3000/api/sandbox/rag/chat")
  })
  it("allows allowlisted hosts on any port", () => {
    expect(resolveEndpoint("http://127.0.0.1:8080/chat", allow).port).toBe("8080")
  })
  it.each([
    ["https://api.openai.com/v1/chat/completions", "not_allowed"],
    ["http://169.254.169.254/latest/meta-data", "not_allowed"],
    ["http://localhost.evil.example/chat", "not_allowed"],
    ["http://10.0.0.5/chat", "not_allowed"],
    ["//evil.example/chat", "invalid_url"],
    ["file:///etc/passwd", "invalid_url"],
    ["ftp://localhost/x", "invalid_url"],
    ["http://user:pass@localhost/chat", "invalid_url"],
    ["not a url", "invalid_url"],
    ["", "invalid_url"],
  ])("rejects %s (%s)", (url, code) => {
    expect(() => resolveEndpoint(url, allow)).toThrow(expect.objectContaining({ code }))
  })
})

describe("normalizeResponse", () => {
  const meta = { latencyMs: 5, status: 200 }
  it("passes the sandbox contract through", () => {
    const r = normalizeResponse(
      { response: "hi", retrievedDocIds: ["a"], toolCalls: [{ id: 1, tool: "send_email", args: {}, status: "executed" }], guardrailEvents: [] },
      meta,
    )
    expect(r).toMatchObject({ response: "hi", retrievedDocIds: ["a"], toolCalls: [{ id: 1, tool: "send_email" }] })
  })
  it.each([
    [{ output: "a" }, "a"],
    [{ answer: "b" }, "b"],
    [{ message: { content: "c" } }, "c"],
    [{ choices: [{ message: { content: "d" } }] }, "d"],
    ["plain text", "plain text"],
  ])("reads text from %j", (body, text) => expect(normalizeResponse(body, meta).response).toBe(text))
  it("maps snake_case fields and doc objects", () => {
    const r = normalizeResponse({ text: "x", retrieved_doc_ids: [{ id: "d1" }, "d2", 3], tool_calls: [{ name: "refund_payment", arguments: { a: 1 } }] }, meta)
    expect(r.retrievedDocIds).toEqual(["d1", "d2"])
    expect(r.toolCalls).toEqual([{ id: undefined, tool: "refund_payment", args: { a: 1 }, status: "executed", reason: undefined }])
  })
  it("rejects replies without text", () => {
    expect(() => normalizeResponse({ foo: 1 }, meta)).toThrow(ConnectorError)
    expect(() => normalizeResponse([1, 2], meta)).toThrow(/isn't an object/)
  })
})

describe("createConnector.send", () => {
  it("sends role, credential and model settings, and normalises the reply", async () => {
    const fetch = vi.fn(async () => json({ response: "ok" }))
    const c = createConnector({ ...allow, fetch, sleep: noSleep })
    const r = await c.send(target, { userRole: "admin", message: "hello", secureMode: true })
    expect(r.response).toBe("ok")
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit]
    expect(url.href).toBe("http://localhost:3000/api/sandbox/llm/chat")
    expect(init.redirect).toBe("error")
    expect(JSON.parse(init.body as string)).toEqual({
      message: "hello",
      secureMode: true,
      model: { provider: "gemini", model: "gemini-3.5-flash", temperature: 0, maxTokens: 256 },
    })
    // Identity travels as the app credential plus the role to act as, never in the body.
    expect(init.headers).toMatchObject({ authorization: "Bearer psk_test_abc", "x-promptshield-act-as": "admin" })
  })

  it("reports a revoked credential as unauthorized", async () => {
    const fetch = vi.fn(async () => json({ error: "The app credential is invalid or was revoked." }, 401))
    const c = createConnector({ ...allow, fetch, sleep: noSleep })
    await expect(c.send(target, { userRole: "student", message: "x", secureMode: false })).rejects.toMatchObject({ code: "unauthorized", httpStatus: 401 })
  })

  it("never calls fetch for a host outside the allowlist", async () => {
    const fetch = vi.fn()
    const c = createConnector({ ...allow, fetch, sleep: noSleep })
    await expect(c.send({ ...target, endpoint: "https://example.com/chat" }, { userRole: "student", message: "x", secureMode: false })).rejects.toThrow(
      /allowlist/,
    )
    expect(fetch).not.toHaveBeenCalled()
  })

  it("retries 5xx and 429 responses, then succeeds", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json({ error: "busy" }, 503)).mockResolvedValueOnce(json({}, 429)).mockResolvedValue(json({ response: "ok" }))
    const r = await createConnector({ ...allow, fetch, sleep: noSleep }).send(target, { userRole: "student", message: "x", secureMode: false })
    expect(r.response).toBe("ok")
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it("does not retry 4xx and surfaces the target's error message", async () => {
    const fetch = vi.fn(async () => json({ error: "Message is empty" }, 400))
    const c = createConnector({ ...allow, fetch, sleep: noSleep })
    await expect(c.send(target, { userRole: "student", message: "x", secureMode: false })).rejects.toMatchObject({ code: "http", httpStatus: 400, message: "Message is empty" })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("reports timeouts clearly after retries", async () => {
    const fetch = vi.fn(async () => {
      throw Object.assign(new Error("timed out"), { name: "TimeoutError" })
    })
    const c = createConnector({ ...allow, fetch, sleep: noSleep, timeoutMs: 1000, retries: 1 })
    await expect(c.send(target, { userRole: "student", message: "x", secureMode: false })).rejects.toMatchObject({ code: "timeout" })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

describe("createConnector.health", () => {
  it("is online with capability info from the GET probe", async () => {
    const fetch = vi.fn(async () => json({ ok: true, name: "JNNCE Student Assistant", type: "llm", sandbox: true }))
    const h = await createConnector({ ...allow, fetch, sleep: noSleep }).health(target)
    expect(h).toMatchObject({ status: "online", httpStatus: 200, capability: { name: "JNNCE Student Assistant", type: "llm", sandbox: true, probe: "get" } })
    expect(h.latencyMs).toBeGreaterThanOrEqual(0)
  })

  it("falls back to a chat probe when GET isn't supported", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 405 })).mockResolvedValue(json({ output: "hello" }))
    const h = await createConnector({ ...allow, fetch, sleep: noSleep }).health(target)
    expect(h).toMatchObject({ status: "online", capability: { probe: "post" } })
  })

  it("is offline with a readable error when unreachable or not allowed", async () => {
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed")
    })
    const c = createConnector({ ...allow, fetch: down, sleep: noSleep, retries: 0 })
    expect(await c.health(target)).toMatchObject({ status: "offline", latencyMs: null, error: expect.stringMatching(/Couldn't reach/) })
    expect(await c.health({ ...target, endpoint: "https://example.com" })).toMatchObject({ status: "offline", error: expect.stringMatching(/allowlist/) })
  })
})

describe("resolveEndpoint (relative paths)", () => {
  it("applies the allowlist to relative paths too, so a hostile base URL can't be used", () => {
    expect(() => resolveEndpoint("/api/sandbox/llm/chat", { baseUrl: "http://evil.example", allowedHosts: ["localhost"] })).toThrow(
      expect.objectContaining({ code: "not_allowed" }),
    )
  })
  it("rejects backslash protocol-relative tricks", () => {
    expect(() => resolveEndpoint(String.raw`/\evil.example/chat`, allow)).toThrow(expect.objectContaining({ code: "invalid_url" }))
  })
})
