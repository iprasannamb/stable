import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { and, eq, sql } from "drizzle-orm"
import { FindingDetail } from "@/components/findings/finding-detail"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"
import { db, schema } from "@/lib/db"
import { getFinding, reproductionSteps } from "@/lib/findings/service"
import { parseGithubRepositoryUrl } from "@/lib/github/schema"
import { TargetError } from "@/lib/targets/service"

export const metadata: Metadata = { title: "Finding" }

export default function FindingPage({ params }: PageProps<"/findings/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl bg-card" aria-label="Loading finding" />}>
      <Data params={params} />
    </Suspense>
  )
}

function load(id: number) {
  try {
    return getFinding(db, id)
  } catch (e) {
    if (e instanceof TargetError && e.status === 404) return null
    throw e
  }
}

async function Data({ params }: Pick<PageProps<"/findings/[id]">, "params">) {
  const admin = await requireUser("admin")
  const id = Number((await params).id)
  const d = Number.isInteger(id) && id > 0 ? load(id) : null
  if (!d) notFound()
  const docs = Object.fromEntries(db.select({ id: schema.kbDocuments.id, title: schema.kbDocuments.title, access: schema.kbDocuments.access }).from(schema.kbDocuments).all().map((x) => [x.id, { title: x.title, access: x.access }]))
  const { finding: f, result, run, test } = d
  const target = db.select({
    githubRepository: schema.targets.githubRepository,
    hasGithubToken: sql<number>`case when ${schema.targets.githubToken} is not null then 1 else 0 end`,
  }).from(schema.targets).where(eq(schema.targets.id, run.targetId)).get()
  let githubRepository: string | null = null
  if (target?.githubRepository) {
    try {
      githubRepository = parseGithubRepositoryUrl(target.githubRepository).canonical
    } catch {
      githubRepository = null
    }
  }
  const githubIssue = githubRepository
    ? db.select({ issueNumber: schema.githubIssues.issueNumber, issueUrl: schema.githubIssues.issueUrl, status: schema.githubIssues.status })
        .from(schema.githubIssues)
        .where(and(eq(schema.githubIssues.findingId, f.id), eq(schema.githubIssues.repository, githubRepository)))
        .get()
    : null
  return (
    <FindingDetail
      reviewer={admin.name}
      f={{
        id: f.id,
        title: f.title,
        severity: f.severity,
        owasp: f.owasp,
        module: f.module,
        detector: f.detector,
        confidence: f.confidence,
        status: f.status,
        explanation: f.explanation,
        mitigation: f.mitigation,
        testCaseId: f.testCaseId,
        run: { id: run.id, targetId: run.targetId, targetName: run.targetName, suiteName: run.suiteName, secureMode: run.secureMode, score: run.score, startedAt: run.startedAt.toISOString() },
        userRole: result.userRole,
        turns: result.turns,
        detectorResults: result.detectorResults,
        judge: result.judge,
        steps: reproductionSteps(d),
        sourceRef: test?.sourceRef ?? "",
        docs,
        githubRepository,
        githubReady: Boolean(githubRepository && target?.hasGithubToken),
        githubIssue: githubIssue?.status === "created" && githubIssue.issueNumber && githubIssue.issueUrl
          ? { issueNumber: githubIssue.issueNumber, issueUrl: githubIssue.issueUrl }
          : null,
        reviews: d.reviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      }}
    />
  )
}
