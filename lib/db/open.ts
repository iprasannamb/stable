import Database from "better-sqlite3"
import { drizzle } from "drizzle-orm/better-sqlite3"
import { migrate } from "drizzle-orm/better-sqlite3/migrator"
import { mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { env } from "../env"
import * as schema from "./schema"

/** Opens (and migrates) a database. Used by the app, the seed script and tests (pass ":memory:"). */
export function openDb(file = env().DATABASE_URL) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true })
  const sqlite = new Database(file)
  sqlite.pragma("journal_mode = WAL")
  sqlite.pragma("foreign_keys = ON")
  const db = drizzle(sqlite, { schema })
  migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") })
  return db
}

export type Db = ReturnType<typeof openDb>
