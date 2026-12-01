import { jsonError, parseBody } from "@/lib/api"
import { adminOnly } from "@/lib/auth/dal"
import { db } from "@/lib/db"
import { createGithubIssuesForFindings, GithubIssueError } from "@/lib/github/issues"
import { githubIssuesRequestSchema } from "@/lib/github/schema"
import { errorResponse } from "@/lib/targets/http"

export async function POST(request: Request) {
  const auth = await adminOnly(request)
  if ("response" in auth) return auth.response
  const body = await parseBody(request, githubIssuesRequestSchema)
  if (!body.ok) return body.response
  try {
    const results = await createGithubIssuesForFindings(db, body.data.findingIds, auth.user.name)
    return Response.json({ results })
  } catch (error) {
    if (error instanceof GithubIssueError) return jsonError(error.status, error.message)
    return errorResponse(error, "findings:github-issues")
  }
}
