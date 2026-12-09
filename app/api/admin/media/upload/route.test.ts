import { beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "./route"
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
