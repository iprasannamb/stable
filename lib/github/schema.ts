import { z } from "zod"

export type GithubRepository = { owner: string; name: string; canonical: string }

export function parseGithubRepositoryUrl(value: string): GithubRepository {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error("Enter a valid GitHub repository URL.")
  }
  const parts = url.pathname.split("/").filter(Boolean)
  if (
    url.protocol !== "https:" ||
    url.hostname.toLowerCase() !== "github.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    parts.length !== 2 ||
    !/^[A-Za-z0-9-]+$/.test(parts[0]) ||
    !/^[A-Za-z0-9._-]+$/.test(parts[1])
  ) {
    throw new Error("Use an HTTPS GitHub repository URL such as https://github.com/owner/repository.")
  }
  const name = parts[1].replace(/\.git$/i, "")
  if (!name) throw new Error("Enter a valid GitHub repository URL.")
  return { owner: parts[0], name, canonical: `${parts[0]}/${name}`.toLowerCase() }
}

export const githubRepositorySchema = z
  .string()
  .trim()
  .max(300, "Repository URL must be 300 characters or fewer.")
  .transform((value) => (value ? value : null))
  .refine(
    (value) => {
      if (value === null) return true
      try {
        parseGithubRepositoryUrl(value)
        return true
      } catch {
        return false
      }
    },
    "Use an HTTPS GitHub repository URL such as https://github.com/owner/repository.",
  )
  .transform((value) => {
    if (value === null) return null
    const { owner, name } = parseGithubRepositoryUrl(value)
    return `https://github.com/${owner}/${name}`
  })

export const githubIssuesRequestSchema = z
  .object({ findingIds: z.array(z.number().int().positive()).min(1).max(50) })
  .refine((body) => new Set(body.findingIds).size === body.findingIds.length, {
    path: ["findingIds"],
    message: "Select each finding only once.",
  })
