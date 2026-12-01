import { readdirSync } from "node:fs"
import { join } from "node:path"
import { migrate } from "drizzle-orm/better-sqlite3/migrator"
import { openDb } from "./open"
import { seed } from "./seed"

const globalForDb = globalThis as unknown as { __db?: ReturnType<typeof openDb>; __dbMigrations?: string }

/** Fingerprint of the migration files, so a dev server that is already running picks up new migrations. */
const migrationsKey = () =>
  readdirSync(join(process.cwd(), "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .join("|")

function init() {
  const key = migrationsKey()
  let db = globalForDb.__db
  if (!db) db = openDb()
  else if (globalForDb.__dbMigrations !== key) migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") })
  if (globalForDb.__dbMigrations !== key) {
    seed(db)
    globalForDb.__dbMigrations = key
  }
  globalForDb.__db = db
  return db
}

let current: ReturnType<typeof openDb> | undefined
// Once per module evaluation, as before: dev reloads re-evaluate this module and pick up new migrations.
const getDb = () => (current ??= init())

/**
 * Process-wide SQLite connection, opened on first use (never at import, so `next build` doesn't touch the DB).
 * Migrations and the idempotent seed run on first open (and again in dev when new migrations appear).
 */
export const db = new Proxy({} as ReturnType<typeof openDb>, {
  get: (_, key) => {
    const real = getDb()
    const v = Reflect.get(real, key, real)
    return typeof v === "function" ? v.bind(real) : v
  },
})

export * as schema from "./schema"
