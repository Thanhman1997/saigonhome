import { afterEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(async () => true),
  getIp: vi.fn(async () => "192.0.2.10"),
  db: {
    select: vi.fn(),
  },
}))

vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: mocks.rateLimit, getClientIp: mocks.getIp }))
vi.mock("@/lib/db", () => ({ db: mocks.db }))
vi.mock("@/lib/db/schema", () => ({ affiliatePartners: "partners" }))
vi.mock("@/lib/affiliate-auth", () => ({ createAffiliateSession: vi.fn(), clearAffiliateSession: vi.fn(), requireAffiliatePartner: vi.fn() }))
vi.mock("@/lib/affiliate-security", () => ({ verifyAffiliatePassword: vi.fn(async (_password: string, stored: string) => stored === "valid-hash") }))

function queryResult(result: unknown[]) {
  return { from: () => ({ where: () => ({ limit: async () => result }) }) }
}

afterEach(() => {
  vi.clearAllMocks()
  vi.resetModules()
})

describe("affiliate partner login action", () => {
  it("rejects inactive accounts and never creates a partner session", async () => {
    mocks.db.select.mockReturnValue(queryResult([{ id: 7, status: "suspended", passwordHash: "valid-hash" }]))
    const { loginAffiliate } = await import("./affiliate-partner")
    const form = new FormData()
    form.set("email", "partner@example.com")
    form.set("password", "correct horse battery staple")
    const result = await loginAffiliate(undefined, form)
    expect(result).toEqual({ error: "Email or password is incorrect." })
    expect(mocks.rateLimit).toHaveBeenCalledTimes(2)
  })

  it("uses a generic error for a wrong password", async () => {
    mocks.db.select.mockReturnValue(queryResult([{ id: 7, status: "active", passwordHash: "invalid-hash" }]))
    const { loginAffiliate } = await import("./affiliate-partner")
    const form = new FormData()
    form.set("email", "partner@example.com")
    form.set("password", "wrong password")
    await expect(loginAffiliate(undefined, form)).resolves.toEqual({ error: "Email or password is incorrect." })
  })
})
