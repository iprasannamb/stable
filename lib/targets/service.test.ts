import { beforeEach, describe, expect, it, vi } from "vitest"
import { issueCredential } from "../apps/connections"
import { decryptSecret } from "../auth/crypto"
import { openDb, type Db } from "../db/open"
import { auditLog, targets } from "../db/schema"
import { seed } from "../db/seed"
import type { Connector } from "../scanner/connector"
import { targetInputSchema } from "./schema"
import { checkHealth, createTarget, deleteTarget, getTargetRow, listTargets, TargetError, updateTarget, type ServiceContext } from "./service"

let ctx: ServiceContext
let db: Db
beforeEach(() => {
  db = openDb(":memory:")
  seed(db)
  ctx = { db, allowedHosts: ["localhost", "127.0.0.1"], baseUrl: "http://localhost:3000", actor: "tester" }
})

const input = (over: Record<string, unknown> = {}) =>
  targetInputSchema.parse({ name: "Local Bot", type: "llm", endpoint: "http://localhost:8000/chat", ...over })

describe("target config validation", () => {
  it("applies defaults (temperature 0, provider auto, default model)", () => {
    expect(input()).toMatchObject({ provider: "auto", model: "default", temperature: 0, maxTokens: 512, secureModeDefault: false })
  })
  it.each([
    [{ name: "x" }, "name"],
    [{ temperature: 3 }, "temperature"],
    [{ maxTokens: 999999 }, "maxTokens"],
    [{ provider: "openai" }, "provider"],
    [{ provider: "gemini", model: "gpt-4o" }, "model"],
    [{ provider: "auto", model: "gemini-3.5-flash" }, "model"],
    [{ testCredentials: { admin: "sk-live-REALLOOKINGKEY" } }, "testCredentials.admin"],
    [{ githubRepository: "https://github.com.evil.example/owner/repo" }, "githubRepository"],
    [{ githubRepository: "http://github.com/owner/repo" }, "githubRepository"],
  ])("rejects %j", (over, field) => {
    const r = targetInputSchema.safeParse({ name: "Local Bot", type: "llm", endpoint: "/x", ...over })
    expect(r.success).toBe(false)
    expect(r.error!.issues.map((i) => i.path.join("."))).toContain(field)
  })
})

describe("target service", () => {
  it("lists the two seeded sample apps and never exposes the live app credential", () => {
    issueCredential(db, "jnnce-assistant", "admin")
    const list = listTargets(db)
    expect(list.map((t) => t.type)).toEqual(["llm", "rag"])
    expect(list[0].connection).toBe("connected")
    expect(list[0].credential).toBeNull()
    expect(JSON.stringify(list)).not.toMatch(/psk_/)
  })

  it("creates a target with a unique slug and audits it", () => {
    const a = createTarget(ctx, input())
    const b = createTarget(ctx, input())
    expect([a.id, b.id]).toEqual(["local-bot", "local-bot-2"])
    expect(db.select().from(auditLog).all().filter((r) => r.action === "create")).toHaveLength(2)
  })

  it("refuses endpoints outside the allowlist", () => {
    expect(() => createTarget(ctx, input({ endpoint: "https://chat.example.com/api" }))).toThrow(
      expect.objectContaining({ status: 403 }) as TargetError,
    )
  })

  it("keeps stored credentials when an update omits them, replaces when provided", () => {
    const t = createTarget(ctx, input({ testCredentials: { staff: "TEST-CRED-A", admin: "TEST-CRED-B" } }))
    updateTarget(ctx, t.id, input({ name: "Renamed", testCredentials: { admin: "TEST-CRED-C" } }))
    const row = getTargetRow(db, t.id)
    expect(row.name).toBe("Renamed")
    expect(row.testCredentials).toEqual({ staff: "TEST-CRED-A", admin: "TEST-CRED-C" })
  })

  it("encrypts the optional GitHub token at rest and never returns it from target APIs", () => {
    const token = "github_pat_test_access_token"
    const updated = updateTarget(ctx, "jnnce-assistant", input({
      githubRepository: "https://github.com/Example/PromptShield.git",
      githubToken: token,
    }))
    const stored = getTargetRow(db, "jnnce-assistant")
    expect(updated).toMatchObject({
      githubRepository: "https://github.com/Example/PromptShield",
      githubTokenConfigured: true,
    })
    expect(JSON.stringify(updated)).not.toContain(token)
    expect(stored.githubToken).not.toContain(token)
    expect(decryptSecret(stored.githubToken!)).toBe(token)
    updateTarget(ctx, "jnnce-assistant", input({ githubRepository: "https://github.com/Example/PromptShield.git" }))
    expect(decryptSecret(getTargetRow(db, "jnnce-assistant").githubToken!)).toBe(token)
  })

  it("resets status when the endpoint changes", () => {
    db.update(targets).set({ status: "online" }).run()
    const updated = updateTarget(ctx, "jnnce-assistant", input({ endpoint: "/api/sandbox/rag/chat" }))
    expect(updated.status).toBe("unknown")
  })

  it("protects sample targets from deletion but deletes custom ones", () => {
    expect(() => deleteTarget(ctx, "jnnce-assistant")).toThrow(expect.objectContaining({ status: 409 }) as TargetError)
    const t = createTarget(ctx, input())
    deleteTarget(ctx, t.id)
    expect(() => getTargetRow(db, t.id)).toThrow(expect.objectContaining({ status: 404 }) as TargetError)
  })

  it("stores health check results on the target and in the audit log", async () => {
    const connector = {
      health: vi.fn(async () => ({ status: "online", latencyMs: 42, httpStatus: 200, capability: null, checkedAt: new Date(0) })),
    } as unknown as Connector
    await checkHealth(ctx, "jnnce-knowledge-portal", connector)
    expect(getTargetRow(db, "jnnce-knowledge-portal")).toMatchObject({ status: "online", latencyMs: 42 })
    expect(db.select().from(auditLog).all().at(-1)).toMatchObject({ entityId: "jnnce-knowledge-portal", action: "health_check", actor: "tester" })
  })
})
