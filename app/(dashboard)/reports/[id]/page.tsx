import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ArrowLeft, Download, ExternalLink } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { requireUser } from "@/lib/auth/dal"

export const metadata: Metadata = { title: "Report" }

export default function ReportPage({ params }: PageProps<"/reports/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[80vh] rounded-2xl bg-card" aria-label="Loading report" />}>
      <Report params={params} />
    </Suspense>
  )
}

async function Report({ params }: { params: PageProps<"/reports/[id]">["params"] }) {
  await requireUser("admin")
  const { id } = await params
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/reports" className="mr-auto inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> All reports
        </Link>
        <a href={`/api/reports/${id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-1.5 text-sm hover:bg-raised">
          <ExternalLink className="size-4" /> Open to save as PDF
        </a>
        <a href={`/api/reports/${id}?download=1`} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">
          <Download className="size-4" /> Download HTML
        </a>
      </div>
      {/* Sandboxed: the report is plain HTML with attack payloads shown as text. */}
      <iframe src={`/api/reports/${id}`} title={`Report for run ${id}`} sandbox="allow-modals allow-scripts" className="h-[78vh] w-full rounded-2xl border border-border bg-white" data-testid="report-frame" />
    </div>
  )
}
