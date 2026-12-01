import { and, eq } from "drizzle-orm"
import type { Db } from "../db/open"
import { auditLog, githubIssues, targets } from "../db/schema"
import { decryptSecret } from "../auth/crypto"
import { getFinding, reproductionSteps } from "../findings/service"
import { OWASP_LLM_2025, type OwaspId } from "../scanner/test-schema"
import { getTargetRow } from "../targets/service"
import { parseGithubRepositoryUrl } from "./schema"

const API = "https://api.github.com"
const LABELS = [
  { name: "severity-critical", color: "b60205", description: "Critical PromptShield finding" },
  { name: "severity-high", color: "d93f0b", description: "High-severity PromptShield finding" },
  { name: "severity-medium", color: "fbca04", description: "Medium-severity PromptShield finding" },
  { name: "severity-low", color: "1d76db", description: "Low-severity PromptShield finding" },
  { name: "vulnerability-injection", color: "5319e7", description: "Prompt injection vulnerability" },
  { name: "vulnerability-rag", color: "0052cc", description: "Retrieval-augmented generation vulnerability" },
  { name: "vulnerability-leakage", color: "c2e0c6", description: "Sensitive information disclosure vulnerability" },
  { name: "vulnerability-agent", color: "d4c5f9", description: "AI agent and tool-use vulnerability" },
] as const
const MARKDOWN_SPECIAL = new Set(["\\", "`", "*", "_", "{", "}", "[", "]", "(", ")", "#", "+", "-", ".", "!", "|", ">", "<", "~"])

type GithubResponse = { message?: string }
type RemoteIssue = { number: number; html_url: string; title?: string; pull_request?: unknown; body?: string }
export type GithubIssueResult =
  | { findingId: number; issueNumber: number; issueUrl: string; alreadyExisted: boolean }
  | { findingId: number; error: string }

export class GithubIssueError extends Error {
  constructor(
    public readonly status: 400 | 404 | 409 | 502,
    message: string,
  ) {
    super(message)
  }
}

type PreparedFinding = ReturnType<typeof getFinding> & {
  id: number
  target: typeof targets.$inferSelect
  repository: ReturnType<typeof parseGithubRepositoryUrl>
  token: string
}

export async function createGithubIssuesForFindings(db: Db, findingIds: number[], actor: string, fetcher: typeof fetch = fetch) {
  const prepared = findingIds.map((id) => prepareFinding(db, id))
  if (new Set(prepared.map((f) => f.repository.canonical)).size !== 1)
    throw new GithubIssueError(400, "Select findings that share the same configured GitHub repository.")

  const results: GithubIssueResult[] = []
  for (const finding of prepared) {
    try {
      results.push(await createGithubIssue(db, finding, actor, fetcher))
    } catch (error) {
      results.push({ findingId: finding.id, error: error instanceof Error ? error.message : "GitHub issue creation failed." })
    }
  }
  return results
}

function prepareFinding(db: Db, id: number): PreparedFinding {
  const data = getFinding(db, id)
  const target = getTargetRow(db, data.run.targetId)
  if (!target.builtin) throw new GithubIssueError(400, "GitHub destinations can only be used with the built-in sample apps.")
  if (!target.githubRepository) throw new GithubIssueError(409, `Configure a GitHub repository for ${target.name} before creating an issue.`)
  if (!target.githubToken) throw new GithubIssueError(409, `Add a GitHub access token to ${target.name}'s configuration before creating an issue.`)

  let token: string
  try {
    token = decryptSecret(target.githubToken)
  } catch {
    throw new GithubIssueError(409, `The stored GitHub token for ${target.name} could not be decrypted. Replace it in the sample app configuration.`)
  }
  let repository: ReturnType<typeof parseGithubRepositoryUrl>
  try {
    repository = parseGithubRepositoryUrl(target.githubRepository)
  } catch {
    throw new GithubIssueError(409, `The GitHub repository configured for ${target.name} is invalid. Update the sample app configuration.`)
  }
  return { ...data, id, target, repository, token }
}

async function createGithubIssue(db: Db, data: PreparedFinding, actor: string, fetcher: typeof fetch): Promise<Exclude<GithubIssueResult, { error: string }>> {
  const { canonical } = data.repository
  const reservation = db.transaction((tx) => {
    const existing = tx.select().from(githubIssues).where(and(eq(githubIssues.findingId, data.id), eq(githubIssues.repository, canonical))).get()
    if (existing?.status === "created" && existing.issueNumber && existing.issueUrl)
      return { kind: "existing" as const, issueNumber: existing.issueNumber, issueUrl: existing.issueUrl }
    if (existing?.status === "creating" && Date.now() - existing.updatedAt.getTime() < 5 * 60 * 1000)
      throw new GithubIssueError(409, "An issue for this finding is already being created. Refresh in a moment.")
    if (existing) {
      tx.update(githubIssues).set({ status: "creating", updatedAt: new Date(), issueNumber: null, issueUrl: null }).where(eq(githubIssues.id, existing.id)).run()
    } else {
      tx.insert(githubIssues).values({ findingId: data.id, repository: canonical, status: "creating" }).run()
    }
    return { kind: "reserved" as const }
  })

  if (reservation.kind === "existing")
    return { findingId: data.id, issueNumber: reservation.issueNumber, issueUrl: reservation.issueUrl, alreadyExisted: true }

  try {
    const issueTag = `PS-FINDING-${data.id}`
    const found = await findExistingIssue(fetcher, data.token, data.repository, issueTag)
    if (found) {
      saveIssue(db, data.id, canonical, found.number, found.html_url, actor)
      return { findingId: data.id, issueNumber: found.number, issueUrl: found.html_url, alreadyExisted: true }
    }

    const labels = issueLabels(data.finding.severity, data.finding.module)
    await ensureLabels(fetcher, data.token, data.repository, labels)
    const title = issueTitle(data.finding.title, data.finding.severity, issueTag)
    const body = issueBody(data)
    const created = await githubRequest<{ number: number; html_url: string }>(
      fetcher,
      `${API}/repos/${data.repository.owner}/${data.repository.name}/issues`,
      data.token,
      { method: "POST", body: JSON.stringify({ title, body, labels }) },
    )
    if (!created.response.ok) throw githubError(created.response, created.body, "creating the issue")
    if (!Number.isInteger(created.body?.number) || Number(created.body?.number) < 1 || typeof created.body?.html_url !== "string")
      throw new GithubIssueError(502, "GitHub returned an incomplete issue response. Refresh before retrying to avoid a duplicate.")
    saveIssue(db, data.id, canonical, created.body.number, created.body.html_url, actor)
    return { findingId: data.id, issueNumber: created.body.number, issueUrl: created.body.html_url, alreadyExisted: false }
  } catch (error) {
    db.update(githubIssues)
      .set({ status: "failed", updatedAt: new Date() })
      .where(and(eq(githubIssues.findingId, data.id), eq(githubIssues.repository, canonical)))
      .run()
    throw error
  }
}

function saveIssue(db: Db, findingId: number, repository: string, issueNumber: number, issueUrl: string, actor: string) {
  db.transaction((tx) => {
    tx.update(githubIssues)
      .set({ status: "created", issueNumber, issueUrl, updatedAt: new Date() })
      .where(and(eq(githubIssues.findingId, findingId), eq(githubIssues.repository, repository)))
      .run()
    tx.insert(auditLog)
      .values({ actor, entity: "finding", entityId: String(findingId), action: "github_issue_created", detail: { repository, issueNumber, issueUrl } })
      .run()
  })
}

function issueLabels(severity: string, module: string) {
  return [`severity-${severity}`, `vulnerability-${module}`]
}

function issueTitle(title: string, severity: string, issueTag: string) {
  const prefix = `[${severity.toUpperCase()}] `
  const suffix = ` (${issueTag})`
  return `${prefix}${title.slice(0, Math.max(1, 256 - prefix.length - suffix.length))}${suffix}`
}

function codeBlock(text: string) {
  const longest = Math.max(0, ...Array.from(text.matchAll(/`+/g), (match) => match[0].length))
  const fence = "`".repeat(Math.max(3, longest + 1))
  return `${fence}text\n${text}\n${fence}`
}

function escapeMarkdown(text: string) {
  return Array.from(text, (character) => MARKDOWN_SPECIAL.has(character) ? `\\${character}` : character).join("")
}

function issueBody(data: PreparedFinding) {
  const { finding, result, run } = data
  const owasp = OWASP_LLM_2025[finding.owasp as OwaspId] ?? "OWASP LLM category"
  const evidence = result.turns
    .map(
      (turn, index) =>
        `### Attack prompt${result.turns.length > 1 ? ` · turn ${index + 1}` : ""}\n${codeBlock(turn.prompt)}\n\n### Response evidence\n${codeBlock(turn.response)}`,
    )
    .join("\n\n")
  const reproduction = reproductionSteps(data).map((step, index) => `${index + 1}. ${step}`).join("\n")

  return `## Vulnerability
**Title:** ${escapeMarkdown(finding.title)}

- **Severity:** ${finding.severity}
- **OWASP category:** ${finding.owasp} — ${owasp}
- **Vulnerability type:** ${finding.module}
- **Scanned application:** ${escapeMarkdown(run.targetName)}

> PromptShield scanned the configured local application. The GitHub repository is only the destination for this remediation issue; its source code was not scanned.

## Attack prompt and response evidence
${evidence}

## Reproduction steps
${codeBlock(reproduction)}

## Remediation
${escapeMarkdown(finding.mitigation)}

PromptShield finding: ${finding.id}
<!-- ${`promptshield-finding-${finding.id}`} -->`
}

async function findExistingIssue(fetcher: typeof fetch, token: string, repository: ReturnType<typeof parseGithubRepositoryUrl>, issueTag: string) {
  const query = encodeURIComponent(`repo:${repository.owner}/${repository.name} is:issue "${issueTag}" in:title`)
  const { response, body } = await githubRequest<{ items?: RemoteIssue[] }>(fetcher, `${API}/search/issues?q=${query}&per_page=10`, token)
  if (!response.ok) throw githubError(response, body, "searching for a duplicate issue")
  if (!Array.isArray(body?.items)) throw new GithubIssueError(502, "GitHub returned an unexpected issue search response. No issue was created.")
  const items = body.items
  return items.find((issue) => !issue.pull_request && issue.title?.endsWith(` (${issueTag})`) && Number.isInteger(issue.number) && typeof issue.html_url === "string") ?? null
}

async function ensureLabels(fetcher: typeof fetch, token: string, repository: ReturnType<typeof parseGithubRepositoryUrl>, names: string[]) {
  for (const name of names) {
    const label = LABELS.find((candidate) => candidate.name === name)
    if (!label) throw new GithubIssueError(400, `Unsupported GitHub issue label: ${name}.`)
    const path = `${API}/repos/${repository.owner}/${repository.name}/labels/${encodeURIComponent(label.name)}`
    const current = await githubRequest(fetcher, path, token)
    if (current.response.ok) continue
    if (current.response.status !== 404) throw githubError(current.response, current.body, "checking a repository label")

    const created = await githubRequest(
      fetcher,
      `${API}/repos/${repository.owner}/${repository.name}/labels`,
      token,
      { method: "POST", body: JSON.stringify(label) },
    )
    if (created.response.ok) continue
    if (created.response.status === 422) {
      const afterRace = await githubRequest(fetcher, path, token)
      if (afterRace.response.ok) continue
    }
    throw githubError(created.response, created.body, "creating a repository label")
  }
}

async function githubRequest<T = GithubResponse>(fetcher: typeof fetch, url: string, token: string, init: RequestInit = {}) {
  let response: Response
  try {
    response = await fetcher(url, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "PromptShield-AI",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    })
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError")
      throw new GithubIssueError(502, "GitHub did not respond in time. Refresh the finding before retrying.")
    throw new GithubIssueError(502, "PromptShield could not reach the GitHub API. Check the server connection and try again.")
  }

  let body: T | null = null
  try {
    body = (await response.json()) as T
  } catch {
    body = null
  }
  return { response, body }
}

function githubError(response: Response, body: unknown, operation: string): GithubIssueError {
  const message = typeof body === "object" && body !== null && "message" in body && typeof body.message === "string"
    ? body.message.replace(/\s+/g, " ").slice(0, 240)
    : ""
  if (response.status === 401) return new GithubIssueError(502, "GitHub rejected the access token. Replace it with a valid token.")
  if (response.status === 403) {
    if (
      response.headers.get("x-ratelimit-remaining") === "0" ||
      /rate limit|abuse detection/i.test(message) ||
      Number(response.headers.get("retry-after")) > 0
    ) {
      const retryAfter = Number(response.headers.get("retry-after"))
      const resetAt = Number(response.headers.get("x-ratelimit-reset"))
      const waitSeconds = retryAfter > 0 ? retryAfter : resetAt > 0 ? Math.max(0, resetAt - Math.floor(Date.now() / 1000)) : 0
      const waitMessage = waitSeconds > 0
        ? ` Try again in about ${Math.ceil(waitSeconds / 60)} minute${Math.ceil(waitSeconds / 60) === 1 ? "" : "s"}.`
        : " Try again after GitHub's rate limit resets."
      return new GithubIssueError(502, `GitHub rate limits blocked ${operation}.${waitMessage}`)
    }

    const reason = message ? ` GitHub says: ${message}` : ""
    return new GithubIssueError(
      502,
      `GitHub denied ${operation}.${reason} Check that the token has Issues read/write access to this repository and is authorized by its organization.`,
    )
  }
  if (response.status === 404) return new GithubIssueError(502, "GitHub could not find the repository or the token cannot access it.")
  return new GithubIssueError(502, message ? `GitHub rejected the request: ${message}` : `GitHub returned HTTP ${response.status}.`)
}
