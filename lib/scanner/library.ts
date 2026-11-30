/** Reads tests-library/**\/*.yaml|json from disk. The only scanner file that touches the filesystem. */
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { mergeTestFiles, type LoadResult } from "./loader"

export const LIBRARY_DIR = join(process.cwd(), "tests-library")

export function loadLibrary(dir = LIBRARY_DIR): LoadResult {
  const files = (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => /\.(ya?ml|json)$/.test(f))
    .sort()
    .map((f) => ({ name: relative(dir, join(dir, f)).replace(/\\/g, "/"), text: readFileSync(join(dir, f), "utf8") }))
  return mergeTestFiles(files)
}
