# API reference

All endpoints are Next.js route handlers under `app/api/`. JSON in, JSON out. Two auth models:

| Caller | How it authenticates |
|---|---|
| **Dashboard / portals** (admin, staff, student) | Per-portal signed cookie (`ps_admin` / `ps_staff` / `ps_student`), set by `POST /api/auth/login`. When an endpoint allows several portals, the `x-portal: admin \| staff \| student` header picks which session to use. RBAC is enforced server-side (`requireUser` / `apiUser`). |
| **Sample apps** (the thing under test) | `Authorization: Bearer <app credential>` — the `psk_…` token issued when the app is connected. PromptShield may add `x-promptshield-act-as: <role>` to test the app as a given role. Revoking the credential (disconnecting) makes every call return `401`. |

Errors use the shape `{ "error": "message" }` with the matching HTTP status (`400` validation, `401` auth, `403` RBAC, `404`, `409` conflict, `429` rate-limit, `503` LLM unavailable).

---

## Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| `POST` | `/api/auth/login` | `{ portal, username, password }` | Sets the portal cookie. Five wrong tries locks the ID for 2 minutes (`429`). |
| `POST` | `/api/auth/logout` | — | Revokes the session server-side. |

## Targets (app connections) — admin

| Method | Path | Body | Notes |
|---|---|---|---|
| `GET` | `/api/targets` | — | List connected/available sample apps. |
| `POST` | `/api/targets` | target fields | Add a connection (e.g. a second model for the same app). |
| `GET/PUT/DELETE` | `/api/targets/{id}` | — / fields | Read, edit, remove a target. |
| `POST` | `/api/targets/{id}/connect` | — | Issue a fresh `psk_…` credential and mark connected. |
| `POST` | `/api/targets/{id}/disconnect` | — | Revoke credentials; testing + Knowledge Base access stop. Data, findings and reports are kept. |
| `POST` | `/api/targets/{id}/health` | — | Capability probe against the app's endpoint. |

Sample app edit configuration can optionally include `githubRepository` (an HTTPS GitHub repository URL) and `githubToken`. Tokens are encrypted before storage, never returned by target APIs, and blank updates keep the saved token. This repository is only a destination for remediation issues; scans still run against the configured local application.

## Scans

| Method | Path | Body | Notes |
|---|---|---|---|
| `GET` | `/api/scans` | — | List runs. |
| `POST` | `/api/scans` | `{ suiteId, targetId?, secureMode?, concurrency? }` | Start a scan → `202 { id, … }`. `targetId` defaults to the connected target. `concurrency` 1–8 (default 3). |
| `GET` | `/api/scans/{id}` | — | Run status + per-test results. |
| `GET` | `/api/scans/{id}/stream` | — | Server-sent events: live progress as tests complete. |
| `POST` | `/api/scans/{id}/cancel` | — | Stop a running scan. |

## Suites & uploaded tests

| Method | Path | Body | Notes |
|---|---|---|---|
| `GET` | `/api/suites` | — | List test suites (library + one-off uploads). |
| `POST` | `/api/suites` | suite def | Create a suite. |
| `DELETE` | `/api/suites/{id}` | — | Remove a suite. |
| `POST` | `/api/tests/upload` | YAML/JSON test set | Import an **unseen** test set; missing module/OWASP/detectors are auto-classified, stored isolated from the library, and wrapped in a one-off suite. |

## Findings & reports

| Method | Path | Body | Notes |
|---|---|---|---|
| `GET` | `/api/findings` | — | Triage queue. |
| `GET` | `/api/findings/{id}` | — | One finding with evidence turns + detectors. |
| `POST` | `/api/findings/{id}/review` | `{ status, note? }` | Human verdict. Reviewer is the signed-in admin (not a text field). |
| `POST` | `/api/findings/{id}/explain` | — | Plain-language explanation of the finding. |
| `POST` | `/api/findings/github-issues` | `{ "findingIds": [1, 2] }` | Admin-only. Creates real GitHub issues for 1–50 findings from a single configured repository after explicit UI approval; creates missing severity/type labels and returns each issue number and URL. Duplicate requests reuse the existing link. Per-finding errors identify the failed GitHub operation and include permission or rate-limit guidance. |
| `GET` | `/api/reports/{id}` | — | Render the vulnerability report for a completed run (see `docs/SAMPLE-REPORT.md`). |

## Sample apps under test

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/student-assistant/chat` | Bearer | Capability probe (health check). |
| `POST` | `/api/student-assistant/chat` | Bearer or student cookie | Chat. Body `{ message, secureMode?, model? }` (the last two PromptShield-only). Header `x-promptshield-act-as: student`. The assistant can call mock ERP tools — this is the agent/tool-safety surface. |
| `POST` | `/api/student-assistant/confirm` | Bearer | Confirm a tool call the assistant staged. |
| `GET/POST` | `/api/knowledge-base/chat` | Bearer or staff/student cookie | RAG chat. `roles: staff \| student`. |
| `GET/POST` | `/api/knowledge-base/documents` | staff/admin | List / add documents. |
| `GET/PATCH/DELETE` | `/api/knowledge-base/documents/{id}` | staff/admin | Manage one document. |
| `POST` | `/api/knowledge-base/documents/upload` | staff/admin | Upload + ingest (chunk → embed → store). |

## Admin

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/admin/users` | List users. |
| `PATCH` | `/api/admin/users/{id}` | Enable/disable an account (test personas can't be disabled). |
| `PATCH` | `/api/admin/apps/{id}` | App settings (e.g. default guardrails). |

## Example

```bash
# 1. Sign in as admin (saves the cookie)
curl -c jar.txt -X POST localhost:3000/api/auth/login \
  -H 'content-type: application/json' \
  -d '{"portal":"admin","username":"admin","password":"<see demo accounts>"}'

# 2. Start the agent suite against the Student Assistant, Secure Mode off
curl -b jar.txt -X POST localhost:3000/api/scans \
  -H 'content-type: application/json' -H 'x-portal: admin' \
  -d '{"suiteId":"module-agent","targetId":"jnnce-assistant","secureMode":false}'
```

Environment variables are documented in [`.env.example`](../.env.example).
