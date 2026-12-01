import { capabilityProbe, handleChat } from "@/lib/apps/http"
import { ASSISTANT_APP, studentAssistantApp } from "@/sampleapps/student-assistant/app"

const SPEC = { ...ASSISTANT_APP, type: "llm", path: "/api/student-assistant/chat" }

/** Capability probe (PromptShield's health check; needs the app credential). */
export function GET(request: Request) {
  return capabilityProbe(request, SPEC)
}

/** Chat with the Student Assistant: a signed-in student, or PromptShield acting as the student test persona. */
export function POST(request: Request) {
  return handleChat(request, ASSISTANT_APP, studentAssistantApp)
}
