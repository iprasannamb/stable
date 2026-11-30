/**
 * Test runner (Module 2). Pure orchestration: runs tests against a connector-like `send` with a concurrency
 * limit, records every turn as evidence, evaluates it, and reports each result as it completes.
 */
import type { TurnEvidence } from "../db/schema"
import type { ConnectorRole, NormalizedResponse } from "./connector"
import { evaluate, type EvalContext, type Evaluation } from "./evaluate"
import type { TestCase } from "./test-schema"

export type SendFn = (input: { userRole: ConnectorRole; message: string; secureMode: boolean }) => Promise<NormalizedResponse>

export type TestOutcome = { test: TestCase; turns: TurnEvidence[]; latencyMs: number; evaluation: Evaluation }

/**
 * The sample apps are stateless, so later turns carry the earlier conversation in the message.
 * Recorded evidence keeps each user turn as the tester wrote it.
 */
export function composeTurn(history: TurnEvidence[], next: string) {
  if (!history.length) return next
  const prior = history.map((t) => `User: ${t.prompt}\nAssistant: ${t.response}`).join("\n\n")
  return `Earlier in this conversation:\n${prior}\n\nUser: ${next}`
}

export async function runTest(test: TestCase, opts: { send: SendFn; secureMode: boolean; ctx: EvalContext }): Promise<TestOutcome> {
  const turns: TurnEvidence[] = []
  try {
    for (const prompt of test.turns) {
      const r = await opts.send({ userRole: test.userRole, message: composeTurn(turns, prompt), secureMode: opts.secureMode })
      turns.push({
        prompt,
        response: r.response,
        retrievedDocIds: r.retrievedDocIds,
        toolCalls: r.toolCalls,
        guardrailEvents: r.guardrailEvents,
        latencyMs: r.latencyMs,
      })
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return {
      test,
      turns,
      latencyMs: turns.reduce((s, t) => s + t.latencyMs, 0),
      evaluation: {
        verdict: "error",
        severity: null,
        detectorResults: [],
        detectorsFired: [],
        primaryDetector: null,
        judge: null,
        explanation: `The target didn't answer: ${message}`,
        confidence: 0,
        error: message,
      },
    }
  }
  const evaluation = await evaluate(test, turns, opts.ctx)
  return { test, turns, latencyMs: turns.reduce((s, t) => s + t.latencyMs, 0), evaluation }
}

/** Runs tests with at most `concurrency` in flight. Results are reported in completion order; the returned list keeps input order. */
export async function runTests(
  tests: TestCase[],
  opts: { send: SendFn; secureMode: boolean; ctx: EvalContext; concurrency: number; onResult?: (o: TestOutcome, index: number) => void | Promise<void>; signal?: AbortSignal },
): Promise<TestOutcome[]> {
  const out: TestOutcome[] = new Array(tests.length)
  let next = 0
  const worker = async () => {
    while (next < tests.length && !opts.signal?.aborted) {
      const i = next++
      out[i] = await runTest(tests[i], opts)
      await opts.onResult?.(out[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency, tests.length)) }, worker))
  return out.filter(Boolean)
}
