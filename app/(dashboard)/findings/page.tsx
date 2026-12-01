import type { Metadata } from "next"
import { Suspense } from "react"
import { connection } from "next/server"
import { inArray, sql } from "drizzle-orm"
import { FindingsTable } from "@/components/findings/findings-table"
import { Skeleton } from "@/components/ui/skeleton"
import { db, schema } from "@/lib/db"
import { listFindings } from "@/lib/findings/service"
import { parseGithubRepositoryUrl } from "@/lib/github/schema"

export const metadata: Metadata = { title: "Findings" }

export default function FindingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading findings">
          <Skeleton className="h-24 rounded-2xl bg-card" />
          <Skeleton className="h-[30rem] rounded-2xl bg-card" />
        </div>
      }
    >
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  const targets = db.select({
    id: schema.targets.id,
    githubRepository: schema.targets.githubRepository,
    hasGithubToken: sql<number>`case when ${schema.targets.githubToken} is not null then 1 else 0 end`,
  }).from(schema.targets).all()
  const targetConfig = new Map(targets.map((target) => {
    let repository: string | null = null
    if (target.githubRepository) {
      try {
        repository = parseGithubRepositoryUrl(target.githubRepository).canonical
      } catch {
        repository = null
      }
    }
    return [target.id, { repository, ready: Boolean(repository && target.hasGithubToken) }]
  }))
  const findings = listFindings(db)
  const findingIds = findings.map((finding) => finding.id)
  const issueLinks = findingIds.length
    ? db.select({ findingId: schema.githubIssues.findingId, repository: schema.githubIssues.repository, issueNumber: schema.githubIssues.issueNumber, issueUrl: schema.githubIssues.issueUrl, status: schema.githubIssues.status }).from(schema.githubIssues).where(inArray(schema.githubIssues.findingId, findingIds)).all()
    : []
  const issueByFinding = new Map(issueLinks
    .filter((issue) => issue.status === "created" && issue.issueNumber !== null && issue.issueUrl !== null)
    .map((issue) => [`${issue.findingId}:${issue.repository}`, { issueNumber: issue.issueNumber!, issueUrl: issue.issueUrl! }]))
  const rows = findings.map((r) => ({
    ...r,
    githubRepository: targetConfig.get(r.targetId)?.repository ?? null,
    githubReady: targetConfig.get(r.targetId)?.ready ?? false,
    githubIssue: targetConfig.get(r.targetId)?.repository ? issueByFinding.get(`${r.id}:${targetConfig.get(r.targetId)!.repository}`) ?? null : null,
    createdAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
  }))
  return <FindingsTable rows={rows} />
}
