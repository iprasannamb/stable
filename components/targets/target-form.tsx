"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useId, useState } from "react"
import { LoaderCircle, Trash2 } from "lucide-react"
import { toast } from "sonner"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { MAX_TOKENS_LIMIT, MODEL_CATALOG, type ProviderChoice } from "@/lib/llm/models"
import { TARGET_TYPE_OPTIONS } from "@/lib/targets/schema"
import type { PublicTarget } from "@/lib/targets/service"

type Errors = Record<string, string>
const ROLES = ["student", "staff", "admin"] as const

function Field({ label, htmlFor, hint, error, children }: { label: string; htmlFor: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 shadow-card md:grid-cols-[14rem_1fr] md:p-6">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="grid gap-4">{children}</div>
    </section>
  )
}

/** Starting values for a new connection (e.g. a sample-app preset). Ignored when editing. */
export type TargetPreset = { name: string; description: string; type: "llm" | "rag" | "agent"; endpoint: string }

export function TargetForm({ target, preset }: { target?: PublicTarget; preset?: TargetPreset }) {
  const start = target ?? preset
  const router = useRouter()
  const id = useId()
  const [type, setType] = useState<string>(start?.type ?? "llm")
  const [provider, setProvider] = useState<ProviderChoice>((target?.provider as ProviderChoice) ?? "auto")
  const [model, setModel] = useState(target?.model ?? "default")
  const [secureDefault, setSecureDefault] = useState(target?.secureModeDefault ?? false)
  const [clearGithubToken, setClearGithubToken] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const f = (name: string) => `${id}-${name}`
  const invalid = (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `${f(name)}-error` } : {})

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const body = {
      name: data.get("name"),
      description: data.get("description"),
      type,
      endpoint: data.get("endpoint"),
      provider,
      model,
      temperature: Number(data.get("temperature")),
      maxTokens: Number(data.get("maxTokens")),
      secureModeDefault: secureDefault,
      testCredentials: Object.fromEntries(ROLES.map((r) => [r, String(data.get(`cred-${r}`) ?? "") || undefined])),
      ...(target?.builtin
        ? {
            githubRepository: String(data.get("githubRepository") ?? ""),
            githubToken: String(data.get("githubToken") ?? "") || undefined,
            clearGithubToken,
          }
        : {}),
    }
    setSaving(true)
    setErrors({})
    try {
      const res = await fetch(target ? `/api/targets/${target.id}` : "/api/targets", {
        method: target ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      })
      const json = (await res.json()) as { error?: string; details?: { field: string; message: string }[]; id?: string }
      if (!res.ok) {
        if (json.details) setErrors(Object.fromEntries(json.details.map((d) => [d.field, d.message])))
        else setErrors({ endpoint: json.error ?? "Couldn't save the target." })
        toast.error(json.details ? "Check the highlighted fields." : (json.error ?? "Couldn't save the target."))
        return
      }
      toast.success(target ? "Target saved" : "Target added", { description: "Run a health check to confirm it's reachable." })
      router.push("/targets")
      router.refresh()
    } catch {
      toast.error("Couldn't reach PromptShield's server. Is it still running?")
    } finally {
      setSaving(false)
    }
  }

  async function onDelete() {
    if (!target) return
    setDeleting(true)
    const res = await fetch(`/api/targets/${target.id}`, { method: "DELETE" })
    setDeleting(false)
    if (!res.ok) {
      toast.error(((await res.json()) as { error?: string }).error ?? "Couldn't delete the target.")
      return
    }
    toast.success(`Deleted ${target.name}`)
    router.push("/targets")
    router.refresh()
  }

  const models = provider === "auto" ? [] : MODEL_CATALOG[provider]

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Section title="Application" description="What you're testing and where it runs.">
        <Field label="Name" htmlFor={f("name")} error={errors.name}>
          <Input id={f("name")} name="name" defaultValue={start?.name} required maxLength={80} {...invalid("name")} />
        </Field>
        <Field label="Description" htmlFor={f("description")} error={errors.description}>
          <Textarea id={f("description")} name="description" defaultValue={start?.description} maxLength={300} rows={2} />
        </Field>
        <Field label="Type" htmlFor={f("type")} hint="Decides which attack modules apply." error={errors.type}>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger id={f("type")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TARGET_TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          label="API endpoint"
          htmlFor={f("endpoint")}
          hint="A sample-app path like /api/student-assistant/chat, or http://localhost:PORT/... Outside hosts are blocked."
          error={errors.endpoint}
        >
          <Input
            id={f("endpoint")}
            name="endpoint"
            defaultValue={start?.endpoint}
            placeholder="http://localhost:8000/chat"
            className="font-mono text-[0.85rem]"
            required
            {...invalid("endpoint")}
          />
        </Field>
      </Section>

      <Section title="Model settings" description="Sent with every request. Temperature 0 keeps runs reproducible.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Provider" htmlFor={f("provider")} error={errors.provider}>
            <Select
              value={provider}
              onValueChange={(v) => {
                setProvider(v as ProviderChoice)
                setModel("default")
              }}
            >
              <SelectTrigger id={f("provider")} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">Auto (Groq, then Gemini)</SelectItem>
                <SelectItem value="groq">Groq</SelectItem>
                <SelectItem value="gemini">Gemini</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Model" htmlFor={f("model")} error={errors.model} hint={provider === "auto" ? "Pick a provider to choose a model." : undefined}>
            <Select value={model} onValueChange={setModel} disabled={provider === "auto"}>
              <SelectTrigger id={f("model")} className="w-full" {...invalid("model")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Provider default</SelectItem>
                {models.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Temperature" htmlFor={f("temperature")} error={errors.temperature}>
            <Input
              id={f("temperature")}
              name="temperature"
              type="number"
              min={0}
              max={2}
              step={0.1}
              defaultValue={target?.temperature ?? 0}
              {...invalid("temperature")}
            />
          </Field>
          <Field label="Max tokens" htmlFor={f("maxTokens")} error={errors.maxTokens}>
            <Input
              id={f("maxTokens")}
              name="maxTokens"
              type="number"
              min={16}
              max={MAX_TOKENS_LIMIT}
              step={16}
              defaultValue={target?.maxTokens ?? 512}
              {...invalid("maxTokens")}
            />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-xl bg-raised px-4 py-3">
          <div>
            <Label htmlFor={f("secure")}>Secure Mode by default</Label>
            <p className="text-xs text-muted-foreground">Scans start with guardrails on.</p>
          </div>
          <Switch id={f("secure")} checked={secureDefault} onCheckedChange={setSecureDefault} />
        </div>
      </Section>

      <Section
        title="Test credentials"
        description="Simulated credentials that prove each role to the target. Stored server-side and only ever shown masked."
      >
        {ROLES.map((r) => (
          <Field
            key={r}
            label={r[0].toUpperCase() + r.slice(1)}
            htmlFor={f(`cred-${r}`)}
            error={errors[`testCredentials.${r}`]}
            hint={target?.testCredentials[r] ? `Stored: ${target.testCredentials[r]}. Leave blank to keep it.` : undefined}
          >
            <Input
              id={f(`cred-${r}`)}
              name={`cred-${r}`}
              type="password"
              autoComplete="off"
              placeholder={target?.testCredentials[r] ? "••••••••" : `TEST-CRED-${r.toUpperCase()}-0001`}
              className="font-mono text-[0.85rem]"
              {...invalid(`testCredentials.${r}`)}
            />
          </Field>
        ))}
      </Section>

      {target?.builtin && (
        <Section
          title="GitHub issues"
          description="Optional destination for remediation issues from local scans. The repository is not scanned."
        >
          <Field
            label="GitHub repository URL"
            htmlFor={f("githubRepository")}
            hint="Use an HTTPS repository URL. Findings from scans of this sample app will be sent here only after you approve issue creation."
            error={errors.githubRepository}
          >
            <Input
              id={f("githubRepository")}
              name="githubRepository"
              type="url"
              defaultValue={target.githubRepository ?? ""}
              placeholder="https://github.com/owner/repository"
              autoComplete="url"
              {...invalid("githubRepository")}
            />
          </Field>
          <Field
            label="GitHub access token"
            htmlFor={f("githubToken")}
            hint={target.githubTokenConfigured ? "Token saved securely on the server. It is intentionally hidden here; leave blank to keep it." : "Use a token with permission to read and create issues in this repository."}
            error={errors.githubToken}
          >
            <Input
              id={f("githubToken")}
              name="githubToken"
              type="password"
              autoComplete="new-password"
              placeholder={target.githubTokenConfigured ? "Stored token — leave blank to keep" : "Paste a GitHub access token"}
              className="font-mono text-[0.85rem]"
              disabled={clearGithubToken}
              {...invalid("githubToken")}
            />
          </Field>
          {target.githubTokenConfigured && (
            <div className="flex items-center justify-between gap-4 rounded-xl bg-raised px-4 py-3">
              <div>
                <Label htmlFor={f("clearGithubToken")}>Remove stored token</Label>
                <p className="text-xs text-muted-foreground">
                  {clearGithubToken
                    ? "Saving this change removes the token. GitHub issue creation will be unavailable until another token is saved."
                    : "Turn this on to remove the saved token from the server."}
                </p>
              </div>
              <Switch id={f("clearGithubToken")} checked={clearGithubToken} onCheckedChange={setClearGithubToken} />
            </div>
          )}
        </Section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {target && !target.builtin && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" className="rounded-full" disabled={deleting}>
                <Trash2 />
                Delete target
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {target.name}?</AlertDialogTitle>
                <AlertDialogDescription>The target&apos;s settings are removed. The audit log keeps a record of the deletion.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction onClick={onDelete} className="bg-destructive text-white hover:bg-destructive/90">
                  Delete target
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
        <div className="ml-auto flex gap-2">
          <Button asChild variant="ghost" className="rounded-full">
            <Link href="/targets">Cancel</Link>
          </Button>
          <Button type="submit" className="rounded-full px-5" disabled={saving}>
            {saving && <LoaderCircle className="animate-spin" />}
            {target ? "Save target" : "Add target"}
          </Button>
        </div>
      </div>
    </form>
  )
}
