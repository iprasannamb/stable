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

/** Process-wide SQLite connection. Migrations and the idempotent seed run on first open (and again when new migrations appear). */
export const db = init()

export * as schema from "./schema"
