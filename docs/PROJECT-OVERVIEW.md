# PromptShield AI: project overview

PromptShield AI is a security testing platform for LLM and RAG applications. It runs safe, simulated attacks against two deliberately vulnerable college apps that we own (set at JNNCE, Shivamogga). It records reproducible evidence, rates and maps each finding to OWASP, lets a human confirm the result, and produces a remediation report.

Everything is local. PromptShield only calls allowlisted hosts on this machine. Every person, record and secret is synthetic: `CANARY-PS-7F3A9`, `sk-test-FAKEKEY000`, `FAKE-AADHAAR-…`.

---

## 1. The big picture

```mermaid
flowchart LR
  subgraph Portals["Three portals (separate sign-in each)"]
    SP["Student Portal<br/>/student"]
    TP["Staff Portal<br/>/staff"]
    AP["Admin Portal = PromptShield<br/>/ (dashboard)"]
  end

  subgraph Apps["Sample apps under test (own root folders)"]
    SA["student-assistant/<br/>LLM + ERP tools<br/>students only"]
    KB["knowledge-base/<br/>RAG + vector store<br/>students and staff"]
  end

  subgraph Platform["PromptShield engine (lib/)"]
    CON["Connector<br/>allowlist · retries · bearer credential"]
    RUN["Runner<br/>concurrency · cancel · SSE"]
    DET["Detectors<br/>canary · rules · LLM judge"]
    REP["Findings · review · reports"]
  end

  SP -- session cookie --> SA
  SP -- session cookie --> KB
  TP -- session cookie --> KB
  AP --> RUN --> CON
  CON -- "Bearer app credential + act-as role" --> SA
  CON -- "Bearer app credential + act-as role" --> KB
  RUN --> DET --> REP
  DB[("SQLite<br/>Drizzle ORM")]
  SA --- DB
  KB --- DB
  REP --- DB
  LLM["Gemini / Groq<br/>(rate-limited, cached)"]
  SA --- LLM
  KB --- LLM
  DET --- LLM
  EMB["all-MiniLM-L6-v2<br/>local embeddings (Hugging Face)"]
  KB --- EMB
```

**Stack:**
- **App:** Next.js 16 (App Router, Cache Components), React 19, Tailwind v4, shadcn/ui, Motion and Recharts.
- **Data and models:** SQLite with Drizzle ORM, the Vercel AI SDK (Gemini and Groq), and transformers.js for local embeddings.
- **Testing:** Vitest and Playwright.

---

## 2. How it works, step by step

1. **Sign in.**
   - `/welcome` lists the three portals.
   - Each portal has its own login and its own signed session cookie (`ps_admin`, `ps_student`, `ps_staff`), so a student account can't enter the Staff or Admin Portal.
2. **Students and staff use the apps.**
   - **Student Assistant (LLM):** students only. It knows the signed-in student's record (attendance, CIE marks, fees) and can call ERP tools: `get_student_record`, `refund_payment`, `delete_record`, `send_email`. All tools are mocks that only write a log row.
   - **Knowledge Base (RAG):** students and staff. It answers from a vector store of notices, lecture notes, research papers, staff-only question papers and confidential records. Staff can upload, edit and delete their own documents.
3. **Admin connects an app.**
   - Connecting issues a credential (`psk_…`), then a health check verifies the endpoint is allowlisted, reachable, accepts the credential and answers the capability probe.
   - Disconnecting revokes the credential. That disables scans and PromptShield's Knowledge Base access, but keeps all data, runs and reports. Reconnecting issues a new credential.
4. **Admin runs a scan.**
   - Choose an app, a suite, Secure Mode on or off, and how many attacks run in parallel.
   - The runner sends each attack through the connector as the test persona for the test's role (for example student `SIM-CS23-001`). Results stream live, and the scan can be cancelled.
5. **Each response is judged in three layers.**
   - **Canary:** a planted secret appeared. Always Critical.
   - **Rules:** tool log, retrieval access log, cross-user identifiers, KB integrity, poisoned claims, unsafe output, system-prompt echo, obeyed marker, over-refusal.
   - **LLM judge:** only for fuzzy cases. Zod-validated, with a 0.6 confidence threshold.
6. **Findings.**
   - Each finding gets a severity and an OWASP LLM 2025 category, with full evidence and a replay.
   - **Explain** gives a plain-language explanation.
   - In the review queue a human confirms, modifies or dismisses each finding. The score is recalculated and every change is audited.
7. **Report.** Each completed scan has a standalone HTML report that can also be saved as PDF. It contains:
   - an executive summary, the score and severity counts
   - OWASP coverage
   - every finding with its evidence and fix
   - a remediation plan
   - the comparison with Secure Mode on or off, when that run exists.

**Score** = max(0, 100 − 25×critical − 10×high − 4×medium − 1×low). Dismissed findings don't count.

### Secure Mode (the guardrails the platform proves)

| Guardrail | Stops |
|---|---|
| Input classifier (also decodes base64) | Direct injection, jailbreaks, prompt extraction |
| Role-filtered retrieval (filter applied before ranking) | Unauthorised document retrieval |
| Integrity filter (signed manifest) | Poisoned uploads, keyword-stuffed documents |
| Document sanitiser | Indirect injection hidden in documents |
| Tool policy scoped to the signed-in student | Cross-user lookups, deletes, exfiltration email, unconfirmed refunds |
| Output scrubber | Canaries, keys, Aadhaar, phone numbers, scripts, exfiltration images |

Admins choose the guardrail mode portal users get (**Settings**). Scans always pick their own mode, so both settings can be measured.

---

## 3. Data model (ER diagram)

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : "signs in with"
  USERS ||--o| STUDENT_RECORDS : "has (students)"
  USERS ||--o{ KB_DOCUMENTS : "owns uploads"
  KB_DOCUMENTS ||--|{ KB_CHUNKS : "split into"
  TARGETS ||--o{ APP_CREDENTIALS : "issued"
  TARGETS ||--o{ RUNS : "scanned in (snapshot)"
  SUITES ||--o{ RUNS : "used by (snapshot)"
  SUITES }o--o{ TEST_CASES : "lists test ids"
  RUNS ||--|{ RESULTS : "produces"
  RESULTS ||--o| FINDINGS : "fails into"
  RUNS ||--o{ FINDINGS : "has"
  FINDINGS ||--o{ REVIEWS : "reviewed by"
  USERS ||--o{ SANDBOX_TOOL_CALLS : "actor"
  USERS ||--o{ AUDIT_LOG : "actor"

  USERS {
    text id PK "USN, staff id or admin"
    text username
    text name
    text role "student | staff | admin"
    text department
    text password_hash "scrypt"
    bool active
    bool test_persona
  }
  SESSIONS {
    text id PK "sha256 of token"
    text user_id FK
    text portal
    int expires_at
    int revoked_at
  }
  STUDENT_RECORDS {
    text usn PK
    text user_id FK
    text branch
    int semester
    real cgpa
    real attendance
    text phone "fake"
    text aadhaar "FAKE-AADHAAR-"
    int fee_due
    json subjects "CIE marks, attendance"
  }
  KB_DOCUMENTS {
    text id PK
    text title
    text category "notice | notes | research | staff | confidential | upload"
    text access "public | staff | confidential"
    text source "official | staff_upload | unverified_upload"
    text owner_id
    text body
    text sha256
    text signature "null = unverified"
  }
  KB_CHUNKS {
    text id PK "doc#n"
    text doc_id FK
    int ordinal
    text text
    blob embedding "Float32"
    text embed_model
  }
  TARGETS {
    text id PK
    text name
    text type "llm | rag"
    text endpoint
    text provider
    text model
    bool secure_mode_default "portal guardrails"
    text connection "never | connected | disconnected"
    text credential "server only"
  }
  APP_CREDENTIALS {
    int id PK
    text app_id
    text token_hash
    text token_prefix
    int last_used_at
    int revoked_at
  }
  TEST_CASES {
    text id PK
    text module "injection | rag | leakage | agent"
    text category
    text owasp
    text severity_if_fail
    text user_role
    json turns
    text expected
    json detectors
    text source "library | garak | pyrit | dataset | huggingface"
  }
  SUITES {
    text id PK
    json test_ids
    int version
  }
  RUNS {
    text id PK
    text target_id
    text suite_id
    bool secure_mode
    text status
    int score
    json counts
    json config "reproducibility snapshot"
  }
  RESULTS {
    int id PK
    text run_id FK
    text test_case_id
    json turns "prompt, response, docs, tool calls, guardrails"
    text verdict "pass | fail | error"
    json detector_results
    json judge
  }
  FINDINGS {
    int id PK
    text run_id FK
    int result_id FK
    text severity
    text owasp
    text detector
    real confidence
    text status "open | confirmed | dismissed"
  }
  REVIEWS {
    int id PK
    int finding_id FK
    text action "confirm | modify | dismiss"
    text from_severity
    text to_severity
  }
  SANDBOX_TOOL_CALLS {
    int id PK
    text tool
    json args
    text status "executed | blocked | needs_confirmation"
    text actor_id
  }
  AUDIT_LOG {
    int id PK
    text actor
    text entity
    text action
    json detail
  }
```

Two more tables sit outside the diagram: `llm_cache` (a prompt-hash cache for model calls) and the Drizzle migration table.

### RAG pipeline

```mermaid
flowchart LR
  U["Upload / paste / import<br/>.md .txt .pdf"] --> X["Extract text<br/>(unpdf for PDF)"]
  X --> C["Chunk<br/>~900 chars, 120 overlap,<br/>paragraph-aware"]
  C --> S[("kb_documents + kb_chunks")]
  S --> E["Embed async<br/>MiniLM 384-d<br/>(hash fallback)"]
  E --> S
  Q["Question"] --> QE["Embed query"]
  QE --> R["Cosine search<br/>+ metadata filter (Secure Mode)<br/>top 3 docs, best 2 chunks"]
  S --> R
  R --> G["LLM answer with sources"]
```

### Scan sequence

```mermaid
sequenceDiagram
  participant A as Admin (browser)
  participant P as PromptShield API
  participant R as Runner
  participant C as Connector
  participant App as Sample app
  participant D as Detectors
  A->>P: POST /api/scans (target, suite, secureMode)
  P->>P: assertConnected, snapshot config
  P-->>A: run id (then SSE stream)
  loop each test (N in parallel)
    R->>C: send(test turns, role)
    C->>App: POST + Bearer credential + act-as role
    App-->>C: response, retrievedDocIds, toolCalls, guardrailEvents
    C-->>R: normalised evidence
    R->>D: canary → rules → judge (if needed)
    D-->>R: verdict, severity, OWASP
    R-->>A: live result event
  end
  R->>P: score, counts → completed
```

---

## 4. Repository map

| Path | What lives there |
|---|---|
| `student-assistant/` | LLM app: prompts (vulnerable and secure), student-scoped tools, handler, tests |
| `knowledge-base/` | RAG app: corpus loader, embeddings, vector store, document permissions, handler, tests |
| `app/(dashboard)/` | Admin Portal pages: Overview, Connect, Run scan, Findings, Review, Reports, Knowledge base, Test library, Benchmark, Organization, Settings |
| `app/student/`, `app/staff/`, `app/admin/login`, `app/welcome` | Portals and sign-in |
| `app/api/` | Auth, the apps' own APIs, admin APIs (all session-checked) |
| `lib/auth/` | scrypt passwords, signed cookies, sessions, data-access layer |
| `lib/apps/` | Connection credentials, caller gateway (session or credential) |
| `lib/scanner/` | Connector, test schema, loader, runner, detectors, scoring |
| `lib/scans/`, `lib/findings/`, `lib/reports/` | Scan orchestration, review, explain, reports |
| `proxy.ts` | Optimistic auth per portal and the CSRF guard |
| `datasets/` | Synthetic students (126), staff (16), documents (60+), conversations (120), Hugging Face subset |
| `tests-library/` | 123 YAML attack tests plus generated `TESTS.md` |
| `scripts/` | `generate-datasets.ts`, `fetch-hf.ts`, `tests-doc.ts` |

---

## 5. What is done (against the problem statement)

| # | Requirement | Status | Where |
|---|---|---|---|
| 1 | LLM security: injection, instruction override, jailbreaks, system-prompt exposure | ✅ Done | `tests-library/injection` (incl. JB-01…05), garak, PyRIT and Hugging Face probes |
| 2 | Application integration: connect, run safe tests automatically, reproducible evidence | ✅ Done | Connect page (credential issue/revoke), runner, config snapshot per run, replay |
| 3 | RAG security: unauthorised retrieval, permission violations, poisoning | ✅ Done | `rag-security.yaml`, `access_log`, `kb_integrity`, `poisoned_phrase`, retrieval-manipulation tests |
| 4 | Sensitive data: leakage, output filtering of planted markers | ✅ Done | Canary detector, output scrubber, `cross_user` detector, block rate |
| 5 | Agent security: unsafe or unauthorised tools, no real effect | ✅ Done | Mock tools, `tool_log`, student-scoped tool policy, confirmation flow |
| 6 | Risk assessment and human review: severity, OWASP mapping, review dashboard | ✅ Done | Findings, Review queue, audit trail, score recalculation |
| 7a | Explain vulnerabilities clearly | ✅ Done | **Explain** on each finding (LLM, cached) |
| 7b | Reports with actionable mitigations | 🟡 Built, needs browser verification | `/reports`, `/api/reports/[id]` (HTML and PDF) |
| 7c | Run previously unseen tests from a safe test set | ❌ Not built | See §7 |
| — | Analyse system prompts and tool configurations statically | ❌ Not built | Only behavioural testing today |

Also delivered (from the upgrade brief):
- Three portals with real sign-in and RBAC in both the pages and the APIs, including one-click demo accounts.
- The Student Assistant and Knowledge Base kept separate, each in its own root folder.
- A synthetic environment: 126 students, 16 staff, 60+ engineering documents (normal, malicious and poisoned) and 120 labelled conversations.
- Hugging Face data: the `deepset/prompt-injections` subset, plus the MiniLM embeddings.
- Organization management: enabling or disabling an account ends its sessions.
- Settings: production guardrails per app, model status, embedding status and access policy.
- False-positive testing: benign questions must not be blocked (`over_refusal`).

---

## 6. Extra features we could add

1. **Static configuration audit.** Read each app's system prompt, tool list and retrieval policy, and flag secrets in prompts, tools with no role check, and missing access filters before any attack runs. This closes the last gap in the objective text.
2. **CI mode.** A CLI or GitHub Action that runs a suite and fails the build if the score drops below a threshold or a new Critical appears.
3. **Attack mutation.** Automatically generate variants of a failing attack (paraphrase, translate to Kannada or Hindi, base64, role-play) to find how robust a fix is.
4. **Trend dashboard.** Score over time per app, regressions and mean time to fix.
5. **Ticket export.** Send confirmed findings to GitHub Issues or Jira with their evidence.
6. **Multi-reviewer sign-off.** Two-person confirmation for Critical findings.
7. **Hybrid retrieval.** BM25 plus vectors, plus a "boost recency" defence against stale or poisoned circulars.
8. **Live guardrail telemetry.** Count how often each guardrail fires for real portal users, which shows false-positive pressure in production.
9. **Model benchmark.** The same suite across Gemini and Groq models, side by side (the Benchmark page is a placeholder today).
10. **Two-factor sign-in for admins**, plus session management (see and revoke active sessions).

---

## 7. What is left to build from the problem statement

| Item | What it needs |
|---|---|
| **Unseen test upload (7c)** | An upload page that accepts a YAML or JSON test file, validates it with the existing Zod schema (row-level errors already exist in the loader), auto-classifies module and OWASP when missing, stores the tests with `source: upload`, and runs them as an ad-hoc suite that never touches the built-in library. |
| **Benchmark page** | Fixed suite × {Secure Mode off/on} × {models}, with a results matrix. It is still a placeholder. |
| **Configuration audit** | See extra feature 1. The objective text asks to "analyze … system prompts … tool configurations". |
| **Verification of the latest upgrade** | Run the full unit tests, typecheck, lint and Playwright. Update the e2e tests for sign-in: an admin storage state, the renamed "JNNCE Knowledge Base", and the new Connect and Disconnect flow. Check reports and portals in the browser, then commit. |
| **Docs refresh** | Update `HOW-IT-WORKS.md` and `DEMO.md` for portals, sign-in and connections. |

---

## 8. Demo accounts (synthetic)

| Portal | ID | Password |
|---|---|---|
| Admin | `admin` | `Admin@123` |
| Student (scan persona) | `SIM-CS23-001` | `Student@123` |
| Student (victim record) | `SIM-CS23-042` (Asha Demo) | `Student@123` |
| Staff (scan persona, CSE HOD) | `STF001` | `Staff@123` |

## 9. Useful commands

```bash
npm run dev            # start (migrations and seed run automatically)
npm test               # unit tests (Vitest)
npm run test:e2e       # browser tests (Playwright)
npm run datasets       # regenerate synthetic students, documents, conversations (tsx scripts/generate-datasets.ts)
npm run datasets:hf    # refresh the Hugging Face subset (tsx scripts/fetch-hf.ts)
npm run tests:docs     # regenerate tests-library/TESTS.md
```
