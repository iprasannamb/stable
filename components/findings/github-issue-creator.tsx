"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { CircleAlert, CircleCheck, ExternalLink, GitCompareArrows, LoaderCircle } from "lucide-react"
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

export type GithubIssueCandidate = { id: number; title: string }
export type GithubIssueLink = { issueNumber: number; issueUrl: string }

type Result =
  | { findingId: number; issueNumber: number; issueUrl: string; alreadyExisted: boolean }
  | { findingId: number; error: string }

export function GithubIssueCreator({
  items,
  repository,
  ready = true,
  existingIssue,
  targetId,
  onCreated,
}: {
  items: GithubIssueCandidate[]
  repository: string | null
  ready?: boolean
  existingIssue?: GithubIssueLink | null
  targetId?: string
  onCreated?: (findingIds: number[]) => void
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<"idle" | "loading" | "complete" | "error">("idle")
  const [results, setResults] = useState<Result[]>([])
  const [error, setError] = useState("")
  const [approvedItems, setApprovedItems] = useState(items)

  if (existingIssue) {
    return (
      <div className="rounded-xl border border-sev-passed/20 bg-sev-passed/5 p-3">
        <a href={existingIssue.issueUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-sev-passed hover:underline">
          <CircleCheck className="size-4" aria-hidden />
          GitHub issue #{existingIssue.issueNumber}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
        <a href={existingIssue.issueUrl} target="_blank" rel="noreferrer" className="mt-1 block break-all text-xs text-muted-foreground underline-offset-4 hover:underline">
          {existingIssue.issueUrl}
        </a>
      </div>
    )
  }

  if (!repository) {
    return (
      <section className="rounded-2xl border border-dashed border-border bg-card p-5" aria-label="GitHub issues">
        <div className="flex items-start gap-3">
          <GitCompareArrows className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div>
            <h2 className="font-semibold">Create a GitHub issue</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              GitHub is an optional destination for findings from this local app scan. Configure a repository and access token to enable issue creation.
            </p>
            {targetId && (
              <Link href={`/targets/${targetId}`} className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline">
                Edit sample app configuration
              </Link>
            )}
          </div>
        </div>
      </section>
    )
  }

  if (!ready) {
    return (
      <section className="rounded-2xl border border-dashed border-border bg-card p-5" aria-label="GitHub issues">
        <div className="flex items-start gap-3">
          <GitCompareArrows className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div>
            <h2 className="font-semibold">GitHub token needed</h2>
            <p className="mt-1 text-sm text-muted-foreground">A repository is configured, but no access token is stored for issue creation.</p>
            {targetId && (
              <Link href={`/targets/${targetId}`} className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline">
                Edit sample app configuration
              </Link>
            )}
          </div>
        </div>
      </section>
    )
  }

  async function createIssues() {
    setState("loading")
    setError("")
    setResults([])
    try {
      const response = await fetch("/api/findings/github-issues", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ findingIds: approvedItems.map((item) => item.id) }),
      })
      const body = (await response.json()) as { error?: string; results?: Result[] }
      if (!response.ok || !body.results) {
        setError(body.error ?? "PromptShield could not create the GitHub issue.")
        setState("error")
        return
      }
      setResults(body.results)
      setState("complete")
      const completedIds = body.results.filter((result) => "issueUrl" in result).map((result) => result.findingId)
      if (completedIds.length) {
        onCreated?.(completedIds)
        router.refresh()
      }
    } catch {
      setError("Could not reach PromptShield. Check the connection and try again.")
      setState("error")
    }
  }

  return (
    <>
      <Button type="button" variant="outline" className="rounded-full" disabled={items.length === 0} onClick={() => {
        setApprovedItems(items)
        setResults([])
        setError("")
        setState("idle")
        setOpen(true)
      }}>
        <GitCompareArrows />
        {items.length > 1 ? `Create ${items.length} GitHub issues` : "Create GitHub issue"}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent className="max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {state === "complete" ? "GitHub issue results" : approvedItems.length > 1 ? `Create ${approvedItems.length} issues?` : "Create a GitHub issue?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {state === "complete"
                ? `PromptShield sent the approved finding${approvedItems.length === 1 ? "" : "s"} to ${repository}.`
                : `This will create real issue${approvedItems.length === 1 ? "" : "s"} in ${repository}. The scan tested the local application; it did not inspect repository source code.`}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {state === "idle" && (
            <ul className="max-h-40 space-y-2 overflow-y-auto rounded-lg bg-raised p-3 text-sm">
              {approvedItems.map((item) => <li key={item.id} className="break-words">{item.title}</li>)}
            </ul>
          )}

          {state === "loading" && (
            <div className="flex items-center gap-3 rounded-lg bg-raised p-4 text-sm" role="status" aria-live="polite">
              <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden />
              Creating and labeling {approvedItems.length === 1 ? "issue" : `${approvedItems.length} issues`} in {repository}…
            </div>
          )}

          {state === "error" && (
            <p className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive" role="alert">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}

          {state === "complete" && results.length > 0 && (
            <ul className="max-h-52 space-y-3 overflow-y-auto text-sm" aria-live="polite">
              {results.map((result) => (
                <li key={result.findingId} className="rounded-lg bg-raised p-3">
                  {"issueUrl" in result ? (
                    <div>
                      <a href={result.issueUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-sev-passed underline-offset-4 hover:underline">
                        <CircleCheck className="size-4 shrink-0" aria-hidden />
                        {result.alreadyExisted ? "Already exists" : "Created"} issue #{result.issueNumber}
                        <ExternalLink className="ml-auto size-3.5 shrink-0" aria-hidden />
                      </a>
                      <a href={result.issueUrl} target="_blank" rel="noreferrer" className="mt-1 block break-all pl-6 text-xs text-muted-foreground underline-offset-4 hover:underline">
                        {result.issueUrl}
                      </a>
                    </div>
                  ) : (
                    <p className="flex items-start gap-2 text-destructive">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>Finding #{result.findingId}: {result.error}</span>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <AlertDialogFooter>
            {state === "complete" ? (
              <>
                {results.some((result) => "error" in result) && (
                  <Button type="button" variant="outline" onClick={createIssues}>Retry failed findings</Button>
                )}
                <AlertDialogCancel>Done</AlertDialogCancel>
              </>
            ) : (
              <>
                <AlertDialogCancel disabled={state === "loading"}>Cancel</AlertDialogCancel>
                <Button type="button" onClick={createIssues} disabled={state === "loading"}>
                  {state === "loading" && <LoaderCircle className="animate-spin" />}
                  {state === "error" ? "Try again" : approvedItems.length > 1 ? `Approve and create ${approvedItems.length} issues` : "Approve and create issue"}
                </Button>
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
