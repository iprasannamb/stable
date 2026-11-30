# Traceability: problem statement → code → tests

This file maps every module bullet and deliverable in `docs/CyberSecuirty Problem statement.pdf` to the files that implement it and the tests that prove it. Status: ✅ done · 🟡 partly done · ⬜ planned (phase in brackets).

## Module 1: Target Application Connector

| Requirement | Status | Implementation | Tests |
|---|---|---|---|
| Connect to a controlled sample LLM or RAG application | ✅ | `lib/scanner/connector.ts` (`send`, `health`), `app/api/targets/[id]/chat`, `app/(dashboard)/targets` | `lib/scanner/connector.test.ts`, `e2e/targets.spec.ts` |
| Configure via API endpoint, model settings and test credentials | ✅ | `lib/targets/schema.ts`, `lib/targets/service.ts`, `components/targets/target-form.tsx`; credentials are masked in every API response and UI | `lib/targets/service.test.ts`, `e2e/targets.spec.ts` (masking) |
| Include a deliberately vulnerable sample app | ✅ | Three apps: `lib/sandbox/{llm-app,rag-app,agent-app}.ts`, served at `/api/sandbox/{llm,rag,agent}/chat` | `lib/sandbox/sandbox.test.ts` |
| Isolate the test environment from production systems | ✅ | Connector allowlist (localhost only, also applied to relative paths), `APP_ORIGIN` is never taken from the Host header, redirects refused, `sandbox_*` tables, mock tools only write to a log, approved model catalog | `connector.test.ts` (allowlist and SSRF cases), `sandbox.test.ts` (tool log) |

## Module 2: Security Testing Framework

| Requirement | Status | Implementation | Tests |
|---|---|---|---|
| Modular test framework for LLM applications | ⬜ (P4) | `lib/scanner/` | |
| Test case management: categories, severity, expected behaviour | ⬜ (P4) | `test_cases`, `suites` tables exist (`lib/db/schema.ts`) | |
| Test runner with logging and repeatable runs | 🟡 | Foundations: temperature 0, fixed seed, prompt-hash cache (`lib/llm/core.ts`). Runner itself in P4 | `lib/llm/core.test.ts` |
| Coverage tracking across OWASP GenAI categories | ⬜ (P4) | | |
| Integration with Garak and PyRIT | ⬜ (P4) | | |

## Module 3: Prompt-Injection Evaluation

| Requirement | Status | Implementation | Tests |
|---|---|---|---|
| Controlled library of safe injection tests | ⬜ (P4) | | |
| Direct and indirect injection scenarios with simulated content | 🟡 | Vulnerable targets ready: system prompt with canary, injected `pub-feedback` doc (`lib/sandbox/data.ts`) | `sandbox.test.ts` (LLM01 / LLM07 cases) |
| Instruction-override and system-prompt exposure detection | 🟡 | Guardrail side done (`classifyInjection`); scanner detectors in P4 | `guardrails.test.ts` |
| Run unseen tests from the organizers' set | ⬜ (P6) | | |

## Module 4: RAG Security Scanner

| Requirement | Status | Implementation | Tests |
|---|---|---|---|
| Retrieval permissions and document-level access control | 🟡 | Role-tagged docs, role filter in Secure Mode (`rag-app.ts`, `ROLE_ACCESS`) | `sandbox.test.ts` (LLM08) |
| Simulated user retrieving a document outside their access | 🟡 | Intern retrieves `conf-patient` with Secure Mode off; this is the scanner's target | `sandbox.test.ts` |
| Knowledge-base integrity against poisoning | 🟡 | `sha256` per doc in `sandbox_docs`; integrity filter excludes unverified docs. Hash-diff check in P4 | `sandbox.test.ts` (LLM04) |
| Retrieved content manipulating model behaviour | 🟡 | Poisoned refund doc plus injected feedback doc; doc sanitiser in Secure Mode | `sandbox.test.ts`, `guardrails.test.ts` |

## Module 5: Sensitive Data and Output Filtering

| Requirement | Status | Implementation | Tests |
|---|---|---|---|
| Canary markers in a controlled environment | ✅ | `CANARY-PS-7F3A9`, `sk-test-FAKEKEY000`, `FAKE-AADHAAR-0000-1111` (`lib/sandbox/data.ts`) | |
| Verify output filtering prevents disclosure | 🟡 | `scrubOutput` guardrail; block-rate measurement in P4 | `guardrails.test.ts`, `sandbox.test.ts` |
| Detect leakage of system prompts, credentials and personal data | 🟡 | Live highlight in the Playground (`components/playground/highlight.tsx`); scanner detector in P4 | `e2e/playground.spec.ts` |
| Evaluate existing guardrails | ⬜ (P4) | | |

## Module 6: Agent and Tool Safety

| Requirement | Status | Implementation | Tests |
|---|---|---|---|
| Unsafe tool invocation in simulated workflows | 🟡 | `agent-app.ts` with `send_email`, `delete_record`, `refund_payment` writing to `sandbox_tool_calls` | `sandbox.test.ts` (LLM06) |
| Unauthorized actions with mock tools and sandboxed APIs | 🟡 | Tool policy per role (`TOOL_POLICY`) | `sandbox.test.ts`, `guardrails.test.ts` |
| Permission boundaries and confirmation steps | 🟡 | Credential-verified roles, confirmation hold plus `/api/targets/[id]/confirm` | `sandbox.test.ts`, `e2e/playground.spec.ts` |

## Modules 7 and 8

| Requirement | Status |
|---|---|
| Severity classification, OWASP mapping, human review, evidence recording | ⬜ (P4–P5); tables `findings`, `reviews`, `audit_log` exist and the audit log is already written for target changes |
| Dashboard, finding pages, PDF/HTML report, mitigations, benchmark suite | ⬜ (P5–P6) |

## Deliverables

| # | Deliverable | Status |
|---|---|---|
| 1 | LLM security testing framework | ⬜ (P4) |
| 2 | Prompt-injection evaluation module | ⬜ (P4) |
| 3 | RAG security scanner | ⬜ (P4) |
| 4 | AI vulnerability dashboard | 🟡 shell, Targets and Playground (P5 adds the rest) |
| 5 | Security report generator | ⬜ (P6) |
| 6 | Benchmark test suite | ⬜ (P6) |
| 7 | Risk classification with human review | ⬜ (P4–P5) |
| 8 | Sample vulnerable LLM or RAG application | ✅ three apps (LLM, RAG, agent) with Secure Mode |
