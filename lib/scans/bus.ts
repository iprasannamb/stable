import { EventEmitter } from "node:events"

/** Live scan events, consumed by the SSE stream. In-process: one server, many browser tabs. */
export type ScanEvent =
  | { type: "result"; result: ResultSummary; completed: number; total: number }
  | { type: "done"; runId: string; status: "completed" | "failed" | "cancelled"; score: number | null; error?: string | null }

export type ResultSummary = {
  id: number
  testCaseId: string
  testName: string
  module: string
  owasp: string
  verdict: "pass" | "fail" | "error"
  severity: string | null
  detector: string | null
  explanation: string
  latencyMs: number
}

const g = globalThis as unknown as { __scanBus?: EventEmitter }
export const scanBus = (g.__scanBus ??= new EventEmitter().setMaxListeners(100))

export const emitScan = (runId: string, e: ScanEvent) => scanBus.emit(runId, e)
