import "server-only"
import { drizzle } from "drizzle-orm/node-postgres"
import { getGuardedPool } from "./safety"
import * as schema from "./media-storage-schema"

export function stagingMediaEnabled() {
  return process.env.VERCEL_ENV !== "production" && (process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development")
}

const globalStaging = globalThis as typeof globalThis & {
  __mediaGuardedDb?: { pool: ReturnType<typeof getGuardedPool>; db: Promise<ReturnType<typeof drizzle<typeof schema>>> }
}

export function getStagingMediaDb() {
  if (!stagingMediaEnabled()) throw new Error("Staging media is unavailable in this environment")
  const pool = getGuardedPool("staging-media", 2)
  if (!globalStaging.__mediaGuardedDb) {
    const db = pool.connect().then((client) => {
      client.release()
      return drizzle(pool, { schema })
    }).catch((error) => {
      globalStaging.__mediaGuardedDb = undefined
      throw error
    })
    globalStaging.__mediaGuardedDb = { pool, db }
  }
  if (globalStaging.__mediaGuardedDb.pool !== pool) throw new Error("Database safety: staging pool changed; restart the process")
  return globalStaging.__mediaGuardedDb.db
}
