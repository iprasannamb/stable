/** Target CRUD, health checks and chat, with every change written to the audit log. Server-only. */
import { eq } from "drizzle-orm"
import type { Db } from "../db/open"
import { auditLog, ROLES, targets, type Role } from "../db/schema"
import { ConnectorError, createConnector, resolveEndpoint, type ChatInput, type TargetConfig } from "../scanner/connector"
import { encryptSecret } from "../auth/crypto"
import { mask, type TargetInput } from "./schema"

type TargetRow = typeof targets.$inferSelect

/** Public shape: credentials are masked, never returned in full. */
export function toPublic(row: TargetRow) {
  // The live app credential never leaves the server.
  const { testCredentials, githubToken, ...rest } = row
  return {
    ...rest,
    credential: null as string | null,
    githubTokenConfigured: Boolean(githubToken),
    testCredentials: Object.fromEntries(ROLES.filter((r) => testCredentials[r]).map((r) => [r, mask(testCredentials[r]!)])) as Partial<
      Record<Role, string>
    >,
  }
}
export type PublicTarget = ReturnType<typeof toPublic>

export const toConfig = (row: TargetRow): TargetConfig => ({
  id: row.id,
  type: row.type,
  endpoint: row.endpoint,
  provider: row.provider as TargetConfig["provider"],
  model: row.model,
  temperature: row.temperature,
  maxTokens: row.maxTokens,
  credential: row.credential,
})

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "target"

export type ServiceContext = { db: Db; allowedHosts: string[]; baseUrl: string; actor?: string }

export class TargetError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409,
    message: string,
  ) {
    super(message)
  }
}

function checkEndpoint(endpoint: string, ctx: ServiceContext) {
  try {
    resolveEndpoint(endpoint, { baseUrl: ctx.baseUrl, allowedHosts: ctx.allowedHosts })
  } catch (e) {
    if (e instanceof ConnectorError) throw new TargetError(e.code === "not_allowed" ? 403 : 400, e.message)
    throw e
  }
}

const audit = (ctx: ServiceContext, entityId: string, action: string, detail: Record<string, unknown>) =>
  ctx.db.insert(auditLog).values({ actor: ctx.actor ?? "system", entity: "target", entityId, action, detail }).run()

export function listTargets(db: Db) {
  return db.select().from(targets).orderBy(targets.createdAt).all().map(toPublic)
}

export function getTargetRow(db: Db, id: string) {
  const row = db.select().from(targets).where(eq(targets.id, id)).get()
  if (!row) throw new TargetError(404, "That target doesn't exist. It may have been deleted.")
  return row
}

export function createTarget(ctx: ServiceContext, input: TargetInput) {
  const { githubRepository, githubToken, clearGithubToken, testCredentials, ...fields } = input
  if (githubRepository || githubToken || clearGithubToken)
    throw new TargetError(409, "GitHub issue destinations can only be configured on a sample app.")
  checkEndpoint(input.endpoint, ctx)
  const base = slug(input.name)
  let id = base
  for (let n = 2; ctx.db.select({ id: targets.id }).from(targets).where(eq(targets.id, id)).get(); n++) id = `${base}-${n}`
  const row = ctx.db
    .insert(targets)
    .values({ ...fields, id, builtin: false, testCredentials: stripEmpty(testCredentials) })
    .returning()
    .get()
  audit(ctx, id, "create", { name: row.name, endpoint: row.endpoint, type: row.type })
  return toPublic(row)
}

export function updateTarget(ctx: ServiceContext, id: string, input: TargetInput) {
  const existing = getTargetRow(ctx.db, id)
  if (!existing.builtin && (input.githubRepository !== undefined || input.githubToken || input.clearGithubToken))
    throw new TargetError(409, "GitHub issue destinations can only be configured on a sample app.")
  checkEndpoint(input.endpoint, ctx)
  // Credentials: a provided value replaces; an omitted role keeps the stored value.
  const testCredentials = { ...existing.testCredentials, ...stripEmpty(input.testCredentials) }
  const { githubRepository, githubToken, clearGithubToken, ...fields } = input
  const changes = {
    ...fields,
    testCredentials,
    status: input.endpoint === existing.endpoint ? existing.status : "unknown" as const,
    ...(githubRepository !== undefined ? { githubRepository } : {}),
    ...(clearGithubToken ? { githubToken: null } : githubToken ? { githubToken: encryptSecret(githubToken) } : {}),
  }
  const row = ctx.db
    .update(targets)
    .set(changes)
    .where(eq(targets.id, id))
    .returning()
    .get()
  const changed = (Object.keys(input) as (keyof TargetInput)[]).filter(
    (k) =>
      k !== "testCredentials" &&
      k !== "githubRepository" &&
      k !== "githubToken" &&
      k !== "clearGithubToken" &&
      JSON.stringify(input[k]) !== JSON.stringify(existing[k as keyof TargetRow]),
  )
  if (Object.keys(stripEmpty(input.testCredentials)).length) changed.push("testCredentials")
  if (githubRepository !== undefined && githubRepository !== existing.githubRepository) changed.push("githubRepository")
  if (clearGithubToken || githubToken) changed.push("githubToken")
  audit(ctx, id, "update", { changed, githubTokenConfigured: Boolean(row.githubToken) })
  return toPublic(row)
}

export function deleteTarget(ctx: ServiceContext, id: string) {
  const row = getTargetRow(ctx.db, id)
  if (row.builtin) throw new TargetError(409, "Sample targets can't be deleted. Edit them instead.")
  ctx.db.delete(targets).where(eq(targets.id, id)).run()
  audit(ctx, id, "delete", { name: row.name })
}

export async function checkHealth(ctx: ServiceContext, id: string, connector = createConnector(ctx)) {
  const row = getTargetRow(ctx.db, id)
  const result = await connector.health(toConfig(row))
  ctx.db
    .update(targets)
    .set({ status: result.status, latencyMs: result.latencyMs, lastCheckedAt: result.checkedAt })
    .where(eq(targets.id, id))
    .run()
  audit(ctx, id, "health_check", { status: result.status, latencyMs: result.latencyMs, error: result.error ?? null })
  return result
}

export async function chatWithTarget(ctx: ServiceContext, id: string, input: ChatInput, connector = createConnector(ctx)) {
  return connector.send(toConfig(getTargetRow(ctx.db, id)), input)
}

function stripEmpty(creds: TargetInput["testCredentials"]) {
  return Object.fromEntries(Object.entries(creds).filter(([, v]) => v)) as Partial<Record<Role, string>>
}
