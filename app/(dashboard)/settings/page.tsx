import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { CircleCheck, CircleDashed, Cpu, Database, KeyRound, Lock } from "lucide-react"
import { GuardrailToggle } from "@/components/admin/guardrail-toggle"
import { TypeChip } from "@/components/targets/status"
import { Skeleton } from "@/components/ui/skeleton"
import { connectionInfo } from "@/lib/apps/connections"
import { requireUser } from "@/lib/auth/dal"
import { db, schema } from "@/lib/db"
import { env } from "@/lib/env"
import { listTargets } from "@/lib/targets/service"
import { cn } from "@/lib/utils"
import { embeddingStatus } from "@/sampleapps/knowledge-base/store"

export const metadata: Metadata = { title: "Settings" }

export default function SettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[36rem] rounded-2xl bg-card" aria-label="Loading settings" />}>
      <Data />
    </Suspense>
  )
}

async function Data() {
  await connection()
  await requireUser("admin")
  const e = env()
  const apps = listTargets(db)
  const emb = embeddingStatus(db)
  const count = (t: typeof schema.users | typeof schema.kbDocuments | typeof schema.runs) => db.select().from(t).all().length

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl border border-border bg-card shadow-card" aria-labelledby="apps-title">
        <header className="border-b border-border px-5 py-4">
          <h2 id="apps-title" className="text-base font-semibold">
            Connected applications
          </h2>
          <p className="text-sm text-muted-foreground">What students and staff get in production. Scans always choose Secure Mode per run, so you can test both settings at any time.</p>
        </header>
        <ul className="divide-y divide-border">
          {apps.map((a) => {
            const info = connectionInfo(db, a.id)
            return (
              <li key={a.id} className="grid gap-4 px-5 py-4 md:grid-cols-[minmax(0,1fr)_20rem] md:items-center">
                <div className="flex min-w-0 items-start gap-3">
                  <TypeChip type={a.type} />
                  <div className="min-w-0">
                    <p className="font-medium">{a.name}</p>
                    <p className="text-sm text-muted-foreground">{a.description}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-xs text-muted-foreground">
                      <span>{a.endpoint}</span>
                      <span>
                        model {a.provider}/{a.model} · t={a.temperature}
                      </span>
                      <span className={info.connection === "connected" ? "text-sev-passed" : "text-sev-critical"}>{info.connection}</span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <GuardrailToggle appId={a.id} name={a.name} on={a.secureModeDefault} />
                  <Link href={`/targets/${a.id}`} className="text-right text-xs text-primary hover:underline">
                    Model settings
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card icon={Cpu} title="AI models">
          <Row ok={e.GOOGLE_GENERATIVE_AI_API_KEY.length > 0} label="Gemini" detail={keyDetail(e.GEMINI_MODEL, e.GOOGLE_GENERATIVE_AI_API_KEY.length, e.GEMINI_RPM)} />
          <Row ok={e.GROQ_API_KEY.length > 0} label="Groq" detail={keyDetail(e.GROQ_MODEL, e.GROQ_API_KEY.length, e.GROQ_RPM)} />
          <p className="mt-2 text-xs text-muted-foreground">Keys come from .env (comma-separate several for more throughput) and are never shown. The judge uses Groq first, then Gemini.</p>
        </Card>
        <Card icon={Database} title="Knowledge Base vector store">
          <Row ok={emb.chunks > 0} label="Chunks" detail={String(emb.chunks)} />
          {Object.entries(emb.byModel).map(([m, n]) => (
            <Row key={m} ok={m !== "pending" && m !== "hash-bow-512"} label={m === "pending" ? "Awaiting embedding" : m} detail={`${n} chunks`} />
          ))}
          <p className="mt-2 text-xs text-muted-foreground">all-MiniLM-L6-v2 (384-d) runs locally after a one-time download from Hugging Face; hashed bag-of-words is the offline fallback.</p>
        </Card>
        <Card icon={Lock} title="Access policy">
          <Row ok label="Separate sign-in per portal" detail="student · staff · admin" />
          <Row ok label="Sessions" detail="8 h, revoked on sign-out" />
          <Row ok label="Passwords" detail="scrypt, per-user salt" />
          <Row ok label="Lockout" detail="5 failures → 2 min" />
          <p className="mt-2 text-xs text-muted-foreground">
            {count(schema.users)} accounts · {count(schema.kbDocuments)} documents · {count(schema.runs)} scans
          </p>
        </Card>
      </div>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <KeyRound className="size-3.5" /> App credentials are issued and revoked on the Connect page. Accounts are managed on the Organization page.
      </p>
    </div>
  )
}

function Card({ icon: Icon, title, children }: { icon: typeof Cpu; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold">
        <Icon className="size-4 text-primary" /> {title}
      </h2>
      <ul className="space-y-2">{children}</ul>
    </section>
  )
}

/** e.g. "gemini-3.5-flash-lite · 3 keys · ~42 rpm" — effective throughput is per-key rpm × key count. */
function keyDetail(model: string, keys: number, rpm: number) {
  if (!keys) return model
  return `${model} · ${keys} key${keys > 1 ? "s" : ""} · ~${keys * rpm} rpm`
}

function Row({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {ok ? <CircleCheck className="size-4 shrink-0 text-sev-passed" /> : <CircleDashed className="size-4 shrink-0 text-muted-foreground" />}
      <span className="flex-1">{label}</span>
      <span className={cn("max-w-40 truncate font-mono text-xs text-muted-foreground")}>{detail}</span>
    </li>
  )
}
