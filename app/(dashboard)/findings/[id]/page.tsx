import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { FindingDetail } from "@/components/findings/finding-detail"
import { Skeleton } from "@/components/ui/skeleton"
import { db, schema } from "@/lib/db"
import { getFinding, reproductionSteps } from "@/lib/findings/service"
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
  const id = Number((await params).id)
  const d = Number.isInteger(id) && id > 0 ? load(id) : null
  if (!d) notFound()
  const docs = Object.fromEntries(db.select({ id: schema.sandboxDocs.id, title: schema.sandboxDocs.title, access: schema.sandboxDocs.access }).from(schema.sandboxDocs).all().map((x) => [x.id, { title: x.title, access: x.access }]))
  const { finding: f, result, run, test } = d
  return (
    <FindingDetail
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
        run: { id: run.id, targetName: run.targetName, suiteName: run.suiteName, secureMode: run.secureMode, score: run.score, startedAt: run.startedAt.toISOString() },
        userRole: result.userRole,
        turns: result.turns,
        detectorResults: result.detectorResults,
        judge: result.judge,
        steps: reproductionSteps(d),
        sourceRef: test?.sourceRef ?? "",
        docs,
        reviews: d.reviews.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      }}
    />
  )
}
