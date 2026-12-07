import { EventEmitter } from "node:events"
import { Pool, type PoolClient } from "pg"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getGuardedPool, validateDatabaseConfig } from "./safety"

vi.mock("server-only", () => ({}))

const staging = "postgresql://test:secret@ep-sparkling-fire-aw5mqsjz.c-12.us-east-1.aws.neon.tech/db?sslmode=verify-full"
const production = "postgresql://test:secret@ep-sparkling-feather-awbvga5y.c-12.us-east-1.aws.neon.tech/db?sslmode=verify-full"
const stagingBranch = "br-little-night-aw1bvci4"
const globals = globalThis as typeof globalThis & {
  __lotusPgPool?: Pool
  __mediaStagingDb?: unknown
  __lotusGuardedPools?: unknown
  __mediaGuardedDb?: unknown
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", staging)
  vi.stubEnv("POSTGRES_URL", production)
  vi.stubEnv("VERCEL_ENV", "development")
  vi.stubEnv("NODE_ENV", "development")
  vi.stubEnv("VERCEL", "")
  vi.stubEnv("PGOPTIONS", "")
  vi.stubEnv("PGPORT", "")
  vi.stubEnv("NODE_TLS_REJECT_UNAUTHORIZED", "")
  delete globals.__lotusPgPool
  delete globals.__mediaStagingDb
  delete globals.__lotusGuardedPools
  delete globals.__mediaGuardedDb
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  delete globals.__lotusPgPool
  delete globals.__mediaStagingDb
  delete globals.__lotusGuardedPools
  delete globals.__mediaGuardedDb
})

function mockCheckout(branch: string | null) {
  const client = {
    query: vi.fn().mockResolvedValue({ rows: [{ branch }] }),
    release: vi.fn(),
  }
  const connect = vi.spyOn(Pool.prototype, "connect").mockImplementation(() => Promise.resolve(client as unknown as PoolClient))
  return { client, connect }
}

describe("fail-closed database isolation", () => {
  it.each(["development", "preview"])("accepts verified staging in %s", async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment)
    const { client, connect } = mockCheckout(stagingBranch)
    const pool = getGuardedPool("main", 5)
    expect(connect).not.toHaveBeenCalled()
    expect(await pool.connect()).toBe(client)
    expect(client.query).toHaveBeenCalledWith("SELECT current_setting('neon.branch_id', true) AS branch")
  })

  it("rejects a missing DATABASE_URL even with a production POSTGRES_URL", () => {
    vi.stubEnv("DATABASE_URL", "")
    expect(() => getGuardedPool("main", 5)).toThrow("DATABASE_URL is required")
  })

  it.each(["development", "preview"])("rejects production endpoint in %s before checkout", (environment) => {
    vi.stubEnv("VERCEL_ENV", environment)
    vi.stubEnv("DATABASE_URL", production)
    const { connect } = mockCheckout(stagingBranch)
    expect(() => getGuardedPool("main", 5)).toThrow("unapproved staging database endpoint")
    expect(connect).not.toHaveBeenCalled()
  })

  it("rejects an unknown host before checkout", () => {
    vi.stubEnv("DATABASE_URL", staging.replace("ep-sparkling-fire-aw5mqsjz.c-12.us-east-1.aws.neon.tech", "unknown.example.com"))
    const { connect } = mockCheckout(stagingBranch)
    expect(() => getGuardedPool("main", 5)).toThrow("unapproved staging database endpoint")
    expect(connect).not.toHaveBeenCalled()
  })

  it("rejects and destroys an unexpected branch before returning a client", async () => {
    const { client } = mockCheckout("br-wrong-branch")
    await expect(getGuardedPool("main", 5).connect()).rejects.toThrow("branch verification failed")
    expect(client.release).toHaveBeenCalledWith(true)
  })

  it("rejects an unavailable branch identity", async () => {
    const { client } = mockCheckout(null)
    await expect(getGuardedPool("main", 5).connect()).rejects.toThrow("branch verification failed")
    expect(client.release).toHaveBeenCalledWith(true)
  })

  it("rejects production in the staging media client before checkout", async () => {
    vi.stubEnv("DATABASE_URL", production)
    const { connect } = mockCheckout(stagingBranch)
    const { getStagingMediaDb } = await import("./staging-media")
    expect(() => getStagingMediaDb()).toThrow("unapproved staging database endpoint")
    expect(connect).not.toHaveBeenCalled()
  })

  it("never replaces or uses an existing pool when its configuration changes", async () => {
    const { connect } = mockCheckout(stagingBranch)
    const first = getGuardedPool("main", 5)
    expect(getGuardedPool("main", 5)).toBe(first)
    vi.stubEnv("DATABASE_URL", staging.replace("/db?", "/another-db?"))
    expect(() => getGuardedPool("main", 5)).toThrow("existing pool configuration changed")
    await expect(first.connect()).rejects.toThrow("existing pool configuration changed")
    expect(connect).not.toHaveBeenCalled()
    vi.stubEnv("DATABASE_URL", staging)
    expect(getGuardedPool("main", 5)).toBe(first)
  })

  it("rejects legacy pools rather than silently reusing them", () => {
    globals.__lotusPgPool = new Pool()
    expect(() => getGuardedPool("main", 5)).toThrow("unverified legacy pool")
  })

  it("verifies callback checkouts before supplying a client", async () => {
    const { client } = mockCheckout("br-wrong-branch")
    const pool = getGuardedPool("main", 5)
    await new Promise<void>((resolve) => {
      pool.connect((error, connection) => {
        expect(error?.message).toContain("branch verification failed")
        expect(connection).toBeUndefined()
        expect(client.release).toHaveBeenCalledWith(true)
        resolve()
      })
    })
  })

  it("checks the branch before dispatching a pool query", async () => {
    const client = Object.assign(new EventEmitter(), {
      release: vi.fn(),
      query: vi.fn((sql: string, _values?: unknown, callback?: (error: null, result: { rows: { value: number }[] }) => void) => {
        if (callback) {
          callback(null, { rows: [{ value: 42 }] })
          return
        }
        return Promise.resolve({ rows: [{ branch: stagingBranch }] })
      }),
    })
    vi.spyOn(Pool.prototype, "connect").mockImplementation(() => Promise.resolve(client as unknown as PoolClient))
    const result = await getGuardedPool("main", 5).query("SELECT 42 AS value")
    expect(result.rows).toEqual([{ value: 42 }])
    expect(client.query.mock.calls[0][0]).toContain("neon.branch_id")
    expect(client.query.mock.calls[1][0]).toBe("SELECT 42 AS value")
    expect(client.release).toHaveBeenCalled()
  })

  it("does not dispatch a pool query if branch verification fails", async () => {
    const { client } = mockCheckout("br-wrong-branch")
    await expect(getGuardedPool("main", 5).query("SELECT 42 AS value")).rejects.toThrow("branch verification failed")
    expect(client.query).toHaveBeenCalledTimes(1)
    expect(client.release).toHaveBeenCalledWith(true)
  })

  it("rejects connection-string host overrides, weak TLS, duplicate parameters and unsafe driver settings", () => {
    for (const url of [staging + "&host=other.example.com", staging.replace("verify-full", "require"), staging + "&sslmode=disable"]) {
      expect(() => validateDatabaseConfig({ DATABASE_URL: url, VERCEL_ENV: "preview", NODE_ENV: "production" })).toThrow()
    }
    expect(() => validateDatabaseConfig({ DATABASE_URL: staging, VERCEL_ENV: "preview", NODE_ENV: "production", PGOPTIONS: "-c neon.branch_id=fake" })).toThrow()
    expect(() => validateDatabaseConfig({ DATABASE_URL: staging, VERCEL_ENV: "preview", NODE_ENV: "production", PGPORT: "9999" })).toThrow()
    expect(() => validateDatabaseConfig({ DATABASE_URL: staging, VERCEL_ENV: "preview", NODE_ENV: "production", NODE_TLS_REJECT_UNAUTHORIZED: "0" })).toThrow()
  })

  it("requires a configured production branch and checks it on checkout", async () => {
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("DATABASE_URL", production)
    vi.stubEnv("NEON_PRODUCTION_BRANCH_ID", "")
    expect(() => getGuardedPool("main", 5)).toThrow("NEON_PRODUCTION_BRANCH_ID")
    vi.stubEnv("NEON_PRODUCTION_BRANCH_ID", "br-verified-production")
    const { client } = mockCheckout("br-verified-production")
    const pool = getGuardedPool("main", 5)
    expect(await pool.connect()).toBe(client)
    expect(() => getGuardedPool("staging-media", 2)).toThrow("unavailable in production")
  })
})
