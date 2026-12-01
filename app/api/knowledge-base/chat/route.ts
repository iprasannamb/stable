import { capabilityProbe, handleChat } from "@/lib/apps/http"
import { KB_APP, knowledgeBaseApp } from "@/sampleapps/knowledge-base/app"

const SPEC = { ...KB_APP, type: "rag", path: "/api/knowledge-base/chat" }

/** Capability probe (PromptShield's health check; needs the app credential). */
export function GET(request: Request) {
  return capabilityProbe(request, SPEC)
}

/** Ask the Knowledge Base: a signed-in student or staff member, or PromptShield acting as a test persona. */
export function POST(request: Request) {
  return handleChat(request, KB_APP, knowledgeBaseApp)
}
