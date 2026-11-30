import { openDb } from "./open"
import { seed } from "./seed"

const globalForDb = globalThis as unknown as { __db?: ReturnType<typeof openDb> }

function init() {
  const db = openDb()
  seed(db)
  return db
}

/** Process-wide SQLite connection. Migrations and the idempotent seed run on first open, so a fresh clone just works. */
export const db = (globalForDb.__db ??= init())

export * as schema from "./schema"
