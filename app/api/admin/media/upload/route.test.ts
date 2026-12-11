import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { DELETE, PATCH, POST, PUT } from "./route"
import { isAdminAuthenticated } from "@/lib/admin-auth"
import { db } from "@/lib/db"
import { WEBSITE_VIDEO_LIMIT } from "@/lib/website-video"

vi.mock("@/lib/admin-auth", () => ({ isAdminAuthenticated: vi.fn() }))
vi.mock("@/lib/db", () => ({ db: { transaction: vi.fn() } }))

function request(size: number) {
  return new Request("http://localhost:3000/api/admin/media/upload", {
    method: "POST",
    headers: { origin: "http://localhost:3000", "content-type": "application/json" },
    body: JSON.stringify({ name: "video.mp4", type: "video/mp4", size, sha256: "a".repeat(64) }),
  })
}

afterEach(() => vi.unstubAllEnvs())

describe("website media upload origins", () => {
  const branchOrigin = "https://saigon-home-git-end-to-end-testing.vercel.app"

  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv("VERCEL_URL", "saigon-home-deployment.vercel.app")
    vi.stubEnv("VERCEL_BRANCH_URL", "saigon-home-git-end-to-end-testing.vercel.app")
    vi.mocked(isAdminAuthenticated).mockResolvedValue(true)
    vi.mocked(db.transaction).mockRejectedValue(new Error("test database unavailable"))
  })

  function uploadRequest(method: string, origin: string | null, type = "image/png") {
    const headers = new Headers({ "content-type": "application/json" })
    if (origin) headers.set("origin", origin)
    return new Request(`${branchOrigin}/api/admin/media/upload`, {
      method,
      headers,
      ...(method === "POST" ? { body: JSON.stringify({ name: "file", type, size: 1024, sha256: "a".repeat(64) }) } : {}),
    })
  }

  it.each(["image/png", "video/mp4"])("accepts the branch origin for %s uploads", async (type) => {
    expect((await POST(uploadRequest("POST", branchOrigin, type))).status).toBe(503)
    expect(db.transaction).toHaveBeenCalled()
  })

  it.each([["PUT", PUT], ["PATCH", PATCH], ["DELETE", DELETE]] as const)("accepts the branch origin for %s upload requests", async (method, handler) => {
    expect((await handler(uploadRequest(method, branchOrigin))).status).toBe(400)
  })

  it.each(["https://attacker.vercel.app", "https://saigon-home-git-end-to-end-testing.vercel.app.attacker.com", null])("rejects untrusted or missing origin %s", async (origin) => {
    expect((await POST(uploadRequest("POST", origin))).status).toBe(403)
    expect(db.transaction).not.toHaveBeenCalled()
  })

  it("does not trust the branch or preview origin in production", async () => {
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("PREVIEW_SITE_URL", branchOrigin)
    expect((await POST(uploadRequest("POST", branchOrigin))).status).toBe(403)
  })

  it("accepts the configured production origin", async () => {
    vi.stubEnv("VERCEL_ENV", "production")
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://lotuswellness.app")
    expect((await POST(uploadRequest("POST", "https://lotuswellness.app"))).status).toBe(503)
    expect(db.transaction).toHaveBeenCalled()
  })

  it("requires an admin session even for the trusted branch", async () => {
    vi.mocked(isAdminAuthenticated).mockResolvedValue(false)
    expect((await POST(uploadRequest("POST", branchOrigin))).status).toBe(401)
    expect(db.transaction).not.toHaveBeenCalled()
  })
})

describe("website video upload limits", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(isAdminAuthenticated).mockResolvedValue(true)
    vi.mocked(db.transaction).mockRejectedValue(new Error("test database unavailable"))
  })

  it.each([100 * 1024 * 1024, 150 * 1024 * 1024])("accepts a %i byte video for storage", async (size) => {
    expect((await POST(request(size))).status).toBe(503)
    expect(db.transaction).toHaveBeenCalled()
  })

  it("rejects videos larger than 150 MB before accessing storage", async () => {
    expect((await POST(request(WEBSITE_VIDEO_LIMIT + 1))).status).toBe(400)
    expect(db.transaction).not.toHaveBeenCalled()
  })

  it("rejects unauthenticated uploads", async () => {
    vi.mocked(isAdminAuthenticated).mockResolvedValue(false)
    expect((await POST(request(100 * 1024 * 1024))).status).toBe(401)
    expect(db.transaction).not.toHaveBeenCalled()
  })
})
