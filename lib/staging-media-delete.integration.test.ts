import { createHash } from "node:crypto"
import { eq } from "drizzle-orm"
import sharp from "sharp"
import { describe, expect, it, vi } from "vitest"
import { mediaAssets, mediaChunks, mediaReferences, mediaVersions } from "./db/media-storage-schema"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/admin-auth", () => ({ isAdminAuthenticated: vi.fn(async () => true) }))

const enabled = process.env.RUN_STAGING_MEDIA_INTEGRATION === "1"

describe.skipIf(!enabled)("isolated staging image deletion", () => {
  it("protects referenced images and deletes an unreferenced private image", async () => {
    const { getStagingMediaDb } = await import("./db/staging-media")
    const { DELETE } = await import("@/app/api/admin/staging-media/asset/route")
    const { POST, PUT, PATCH } = await import("@/app/api/admin/staging-media/route")
    const { GET } = await import("@/app/api/admin/staging-media/file/route")
    const { isAdminAuthenticated } = await import("@/lib/admin-auth")
    const db = await getStagingMediaDb()
    const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#778899" } }).png().toBuffer()
    const uploadUrl = "http://localhost:3000/api/admin/staging-media"
    const headers = { origin: "http://localhost:3000" }
    const started = await POST(new Request(uploadUrl, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ name: "delete-integration-test.png", type: "image/png", size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }) }))
    expect(started.status).toBe(201)
    const { id: versionId } = await started.json()
    const [version] = await db.select({ assetId: mediaVersions.assetId }).from(mediaVersions).where(eq(mediaVersions.id, versionId))
    const created = { assetId: version.assetId, versionId: versionId as string, referenceId: "" }
    try {
      expect((await PUT(new Request(`${uploadUrl}?id=${versionId}&index=0`, { method: "PUT", headers, body: new Uint8Array(bytes) }))).status).toBe(200)
      expect((await PATCH(new Request(`${uploadUrl}?id=${versionId}`, { method: "PATCH", headers }))).status).toBe(200)
      const [reference] = await db.insert(mediaReferences).values({ assetId: created.assetId, versionId, entityType: "test", entityId: created.assetId, fieldPath: "image" }).returning({ id: mediaReferences.id })
      created.referenceId = reference.id
    } catch (error) {
      await db.delete(mediaChunks).where(eq(mediaChunks.versionId, created.versionId))
      await db.update(mediaAssets).set({ currentVersionId: null }).where(eq(mediaAssets.id, created.assetId))
      await db.delete(mediaVersions).where(eq(mediaVersions.id, created.versionId))
      await db.delete(mediaAssets).where(eq(mediaAssets.id, created.assetId))
      throw error
    }
    const url = `http://localhost:3000/api/admin/staging-media/asset?id=${created.versionId}`
    const request = (origin = "http://localhost:3000") => new Request(url, { method: "DELETE", headers: { origin } })
    const fileUrl = `http://localhost:3000/api/admin/staging-media/file?id=${created.versionId}`
    const originalEnv = process.env.VERCEL_ENV
    try {
      vi.mocked(isAdminAuthenticated).mockResolvedValueOnce(false)
      expect((await DELETE(request())).status).toBe(401)
      expect((await DELETE(request("https://invalid.example"))).status).toBe(403)
      process.env.VERCEL_ENV = "production"
      expect((await DELETE(request())).status).toBe(404)
      if (originalEnv === undefined) delete process.env.VERCEL_ENV
      else process.env.VERCEL_ENV = originalEnv
      expect((await DELETE(request())).status).toBe(409)
      const existing = await GET(new Request(fileUrl))
      expect(existing.status).toBe(200)
      expect(Buffer.from(await existing.arrayBuffer())).toEqual(bytes)
      await db.delete(mediaReferences).where(eq(mediaReferences.id, created.referenceId))
      expect((await DELETE(request())).status).toBe(200)
      expect((await GET(new Request(fileUrl))).status).toBe(404)
      expect(await db.select({ id: mediaAssets.id }).from(mediaAssets).where(eq(mediaAssets.id, created.assetId))).toHaveLength(0)
      expect(await db.select({ id: mediaVersions.id }).from(mediaVersions).where(eq(mediaVersions.id, created.versionId))).toHaveLength(0)
      expect(await db.select({ id: mediaChunks.versionId }).from(mediaChunks).where(eq(mediaChunks.versionId, created.versionId))).toHaveLength(0)
    } finally {
      if (originalEnv === undefined) delete process.env.VERCEL_ENV
      else process.env.VERCEL_ENV = originalEnv
      vi.mocked(isAdminAuthenticated).mockReset().mockResolvedValue(true)
      await db.delete(mediaReferences).where(eq(mediaReferences.id, created.referenceId))
      await db.delete(mediaChunks).where(eq(mediaChunks.versionId, created.versionId))
      await db.update(mediaAssets).set({ currentVersionId: null }).where(eq(mediaAssets.id, created.assetId))
      await db.delete(mediaVersions).where(eq(mediaVersions.id, created.versionId))
      await db.delete(mediaAssets).where(eq(mediaAssets.id, created.assetId))
    }
  }, 60000)
})
