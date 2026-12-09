import { beforeEach, describe, expect, it, vi } from "vitest"

const admin = vi.hoisted(() => vi.fn())
const handleUpload = vi.hoisted(() => vi.fn())
vi.mock("@/lib/admin-auth", () => ({ isAdminAuthenticated: admin }))
vi.mock("@vercel/blob/client", () => ({ handleUpload }))

import { POST } from "./route"

function request(origin?: string) {
  return new Request("http://localhost/api/admin/upload/client", {
    method: "POST",
    headers: { "content-type": "application/json", ...(origin ? { origin } : {}) },
    body: "{}",
  })
}

describe("admin Blob upload token authorization", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    admin.mockResolvedValue(true)
    handleUpload.mockResolvedValue({ ok: true })
  })

  it("rejects unauthenticated requests", async () => {
    admin.mockResolvedValue(false)
    expect((await POST(request("http://localhost"))).status).toBe(401)
    expect(handleUpload).not.toHaveBeenCalled()
  })

  it.each([undefined, "https://attacker.example"])("rejects an untrusted origin", async (origin) => {
    expect((await POST(request(origin))).status).toBe(403)
    expect(handleUpload).not.toHaveBeenCalled()
  })

  it("accepts an authorized same-origin request", async () => {
    expect((await POST(request("http://localhost"))).status).toBe(200)
    expect(handleUpload).toHaveBeenCalledOnce()
  })
})
