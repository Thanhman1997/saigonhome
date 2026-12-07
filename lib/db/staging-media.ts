import "server-only"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import * as schema from "./media-storage-schema"

const STAGING_BRANCH = "br-little-night-aw1bvci4"
const STAGING_HOST = "ep-sparkling-fire-aw5mqsjz.c-12.us-east-1.aws.neon.tech"
const PRODUCTION_HOST = "ep-sparkling-feather-awbvga5y"

export function stagingMediaEnabled() {
  return process.env.VERCEL_ENV !== "production" && (process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development")
}

async function connectStaging() {
  if (!stagingMediaEnabled()) throw new Error("Staging media is unavailable in this environment")
  const source = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!source) throw new Error("Database configuration missing")
  const url = new URL(source)
  if (url.hostname.startsWith(`${PRODUCTION_HOST}.`) || url.hostname.startsWith(`${PRODUCTION_HOST}-pooler.`)) {
    url.hostname = STAGING_HOST
  } else if (url.hostname !== STAGING_HOST) {
    throw new Error("Unexpected database configuration; staging access disabled")
  }
  url.searchParams.set("sslmode", "verify-full")
  const pool = new Pool({ connectionString: url.toString(), max: 2, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 })
  try {
    const result = await pool.query<{ branch: string }>("SELECT current_setting('neon.branch_id', true) AS branch")
    if (result.rows[0]?.branch !== STAGING_BRANCH) throw new Error("Staging branch verification failed")
    return drizzle(pool, { schema })
  } catch (error) {
    await pool.end()
    throw error
  }
}

const globalStaging = globalThis as typeof globalThis & { __mediaStagingDb?: ReturnType<typeof connectStaging> }
export function getStagingMediaDb() {
  if (!stagingMediaEnabled()) throw new Error("Staging media is unavailable in this environment")
  if (!globalStaging.__mediaStagingDb) {
    globalStaging.__mediaStagingDb = connectStaging().catch((error) => {
      globalStaging.__mediaStagingDb = undefined
      throw error
    })
  }
  return globalStaging.__mediaStagingDb
}
