import { db } from "@/lib/db"
import { scanBus, type ScanEvent } from "@/lib/scans/bus"
import { getRun, runSummaries } from "@/lib/scans/service"
import { errorResponse } from "@/lib/targets/http"
import { adminOnly } from "@/lib/auth/dal"

/**
 * Server-Sent Events for one run: a snapshot first (so reconnects and late joiners catch up), then live
 * `result` events, then `done`. The client de-duplicates by result id.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/scans/[id]/stream">) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const { id } = await ctx.params
  let run: ReturnType<typeof getRun>
  try {
    run = getRun(db, id)
  } catch (e) {
    return errorResponse(e, "scans:stream")
  }

  const enc = new TextEncoder()
  let cleanup = () => {}
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      const close = () => {
        cleanup()
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      }
      // Subscribe before the snapshot so no result can slip between the two.
      const onEvent = (e: ScanEvent) => {
        send(e.type, e)
        if (e.type === "done") close()
      }
      scanBus.on(id, onEvent)
      const ping = setInterval(() => controller.enqueue(enc.encode(": keep-alive\n\n")), 15_000)
      cleanup = () => {
        scanBus.off(id, onEvent)
        clearInterval(ping)
      }
      request.signal.addEventListener("abort", close)

      const fresh = getRun(db, id)
      send("snapshot", { run: fresh, results: runSummaries(db, id) })
      if (fresh.status !== "running" && fresh.status !== "queued") {
        send("done", { type: "done", runId: id, status: fresh.status, score: fresh.score, error: fresh.error })
        close()
      }
    },
    cancel() {
      cleanup()
    },
  })

  void run
  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" },
  })
}
