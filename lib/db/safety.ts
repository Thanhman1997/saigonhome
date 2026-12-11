import { createHash } from "node:crypto"
import { Pool, type PoolClient } from "pg"

const STAGING_HOST = "ep-sparkling-fire-aw5mqsjz.c-12.us-east-1.aws.neon.tech"
const STAGING_BRANCH = "br-little-night-aw1bvci4"
const PRODUCTION_HOSTS = new Set([
  "ep-sparkling-feather-awbvga5y.c-12.us-east-1.aws.neon.tech",
  "ep-sparkling-feather-awbvga5y-pooler.c-12.us-east-1.aws.neon.tech",
])

type Environment = "staging" | "production"
type GuardConfig = { connectionString: string; environment: Environment; branch: string; fingerprint: string }
type GuardedPoolRecord = { pool: GuardedPool; fingerprint: string }
type PoolCallback = (error: Error | undefined, client: PoolClient | undefined, done: (release?: unknown) => void) => void

function databaseEnvironment(env: NodeJS.ProcessEnv): Environment {
  if (env.VERCEL_ENV && !["development", "preview", "production"].includes(env.VERCEL_ENV)) {
    throw new Error("Database safety: unrecognized VERCEL_ENV")
  }
  if (env.VERCEL && !env.VERCEL_ENV) throw new Error("Database safety: VERCEL_ENV is required on Vercel")
  if (env.VERCEL_ENV === "production") {
    if (env.NODE_ENV !== "production") throw new Error("Database safety: conflicting runtime environment")
    return "production"
  }
  return "staging"
}

export function validateDatabaseConfig(env: NodeJS.ProcessEnv = process.env, stagingOnly = false): GuardConfig {
  const environment = databaseEnvironment(env)
  if (stagingOnly && environment !== "staging") throw new Error("Database safety: staging access is unavailable in production")
  const connectionString = env.DATABASE_URL
  if (!connectionString) throw new Error("Database safety: DATABASE_URL is required; fallback is disabled")
  let url: URL
  try {
    url = new URL(connectionString)
  } catch {
    throw new Error("Database safety: DATABASE_URL is invalid")
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.username || !url.password || !url.pathname || url.pathname === "/" || url.pathname.slice(1).includes("/") || url.hash || (url.port && url.port !== "5432")) {
    throw new Error("Database safety: DATABASE_URL must specify a complete PostgreSQL connection")
  }
  const allowedHost = environment === "staging" ? url.hostname === STAGING_HOST : PRODUCTION_HOSTS.has(url.hostname)
  if (!allowedHost) throw new Error(`Database safety: unapproved ${environment} database endpoint`)
  const keys = [...url.searchParams.keys()]
  if (keys.some((key) => !["sslmode", "channel_binding"].includes(key)) || new Set(keys).size !== keys.length || url.searchParams.get("sslmode") !== "verify-full" || (url.searchParams.has("channel_binding") && !["require", "prefer", "disable"].includes(url.searchParams.get("channel_binding")!))) {
    throw new Error("Database safety: unsupported connection options or missing sslmode=verify-full")
  }
  if (env.PGOPTIONS || (env.PGPORT && env.PGPORT !== "5432") || env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new Error("Database safety: unsafe PostgreSQL or TLS environment settings")
  }
  const branch = environment === "staging" ? STAGING_BRANCH : env.NEON_PRODUCTION_BRANCH_ID
  if (!branch || !/^br-[a-z0-9-]+$/.test(branch) || (environment === "production" && branch === STAGING_BRANCH)) {
    throw new Error("Database safety: a verified NEON_PRODUCTION_BRANCH_ID is required in production")
  }
  const fingerprint = createHash("sha256").update(JSON.stringify([connectionString, environment, branch])).digest("hex")
  return { connectionString, environment, branch, fingerprint }
}

export async function verifyDatabaseBranch(client: Pick<PoolClient, "query">, expectedBranch: string): Promise<void> {
  const result = await client.query<{ branch: string | null }>("SELECT current_setting('neon.branch_id', true) AS branch")
  if (result.rows[0]?.branch !== expectedBranch) throw new Error("Database safety: Neon branch verification failed")
}

class GuardedPool extends Pool {
  private readonly guard: GuardConfig

  constructor(config: GuardConfig, max: number) {
    super({ connectionString: config.connectionString, max, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 })
    this.guard = config
  }

  connect(): Promise<PoolClient>
  connect(callback: PoolCallback): void
  connect(callback?: PoolCallback): Promise<PoolClient> | void {
    const checkout = async () => {
      const current = validateDatabaseConfig()
      if (current.fingerprint !== this.guard.fingerprint) throw new Error("Database safety: existing pool configuration changed; restart the process")
      const client = await super.connect()
      try {
        await verifyDatabaseBranch(client, this.guard.branch)
        return client
      } catch (error) {
        client.release(true)
        throw error
      }
    }
    if (callback) {
      void checkout().then((client) => callback(undefined, client, (release) => client.release(release as Error | boolean | undefined)), (error: unknown) => callback(error instanceof Error ? error : new Error("Database safety: connection verification failed"), undefined, () => {}))
      return
    }
    return checkout()
  }
}

const globals = globalThis as typeof globalThis & {
  __lotusPgPool?: Pool
  __mediaStagingDb?: unknown
  __lotusGuardedPools?: Record<string, GuardedPoolRecord>
}

export function getGuardedPool(name: "main" | "staging-media", max: number): GuardedPool {
  const config = validateDatabaseConfig(process.env, name === "staging-media")
  if ((name === "main" && globals.__lotusPgPool) || (name === "staging-media" && globals.__mediaStagingDb)) {
    throw new Error("Database safety: an unverified legacy pool exists; restart the process")
  }
  const pools = (globals.__lotusGuardedPools ??= {})
  const existing = pools[name]
  if (existing) {
    if (existing.fingerprint !== config.fingerprint) throw new Error("Database safety: existing pool configuration changed; restart the process")
    return existing.pool
  }
  const pool = new GuardedPool(config, max)
  pools[name] = { pool, fingerprint: config.fingerprint }
  return pool
}
