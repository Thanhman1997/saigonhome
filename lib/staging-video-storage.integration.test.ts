import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { describe, expect, it, vi } from "vitest"
import { mediaAssets, mediaChunks, mediaReferences, mediaVersions } from "./db/media-storage-schema"
import { STAGING_CHUNK_LIMIT } from "./staging-media-validation"
import { probeStagingVideo } from "./staging-video-probe"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/admin-auth", () => ({ isAdminAuthenticated: vi.fn(async () => true) }))

const enabled = process.env.RUN_STAGING_MEDIA_INTEGRATION === "1"

describe.skipIf(!enabled)("isolated Neon staging video storage", () => {
  it("cancels only unreferenced, unfinished private uploads", async () => {
    const { getStagingMediaDb } = await import("./db/staging-media")
    const { DELETE } = await import("@/app/api/admin/staging-media/route")
    const { GET: getFile } = await import("@/app/api/admin/staging-media/file/route")
    const { isAdminAuthenticated } = await import("@/lib/admin-auth")
    const db = await getStagingMediaDb()
    const created = await db.transaction(async (tx) => {
      const [asset] = await tx.insert(mediaAssets).values({ name: "integration-cancellation.png", visibility: "private" }).returning({ id: mediaAssets.id })
      const [version] = await tx.insert(mediaVersions).values({ assetId: asset.id, mimeType: "image/png", byteSize: 3, sha256: "0".repeat(64), visibility: "private", status: "uploading" }).returning({ id: mediaVersions.id })
      await tx.insert(mediaChunks).values({ versionId: version.id, chunkIndex: 0, data: Buffer.from("abc") })
      const [reference] = await tx.insert(mediaReferences).values({ assetId: asset.id, versionId: version.id, entityType: "test", entityId: asset.id, fieldPath: "image" }).returning({ id: mediaReferences.id })
      return { assetId: asset.id, versionId: version.id, referenceId: reference.id }
    })
    const url = `http://localhost:3000/api/admin/staging-media?id=${created.versionId}`
    const request = (origin: string) => new Request(url, { method: "DELETE", headers: { origin } })
    const sameOrigin = () => request("http://localhost:3000")
    const fileUrl = `http://localhost:3000/api/admin/staging-media/file?id=${created.versionId}`
    const expectIntact = async () => {
      expect(await db.select({ id: mediaAssets.id }).from(mediaAssets).where(eq(mediaAssets.id, created.assetId))).toHaveLength(1)
      expect(await db.select({ id: mediaVersions.id }).from(mediaVersions).where(eq(mediaVersions.id, created.versionId))).toHaveLength(1)
      const chunks = await db.select({ data: mediaChunks.data }).from(mediaChunks).where(eq(mediaChunks.versionId, created.versionId))
      expect(chunks).toHaveLength(1)
      expect(chunks[0].data).toEqual(Buffer.from("abc"))
    }
    let siblingId: string | undefined
    const originalVercelEnv = process.env.VERCEL_ENV
    try {
      vi.mocked(isAdminAuthenticated).mockResolvedValueOnce(false)
      expect((await DELETE(sameOrigin())).status).toBe(401)
      expect((await DELETE(request("https://invalid.example"))).status).toBe(403)
      expect((await DELETE(new Request("http://localhost:3000/api/admin/staging-media?id=invalid", { method: "DELETE", headers: { origin: "http://localhost:3000" } }))).status).toBe(400)
      process.env.VERCEL_ENV = "production"
      expect((await DELETE(sameOrigin())).status).toBe(404)
      if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV
      else process.env.VERCEL_ENV = originalVercelEnv
      expect((await DELETE(sameOrigin())).status).toBe(409)
      await expectIntact()
      await db.update(mediaReferences).set({ versionId: null }).where(eq(mediaReferences.id, created.referenceId))
      expect((await DELETE(sameOrigin())).status).toBe(409)
      await expectIntact()
      await db.delete(mediaReferences).where(eq(mediaReferences.id, created.referenceId))
      for (const status of ["ready", "failed"]) {
        await db.update(mediaVersions).set({ status }).where(eq(mediaVersions.id, created.versionId))
        expect((await DELETE(sameOrigin())).status).toBe(409)
        await expectIntact()
      }
      await db.update(mediaVersions).set({ status: "uploading", visibility: "public" }).where(eq(mediaVersions.id, created.versionId))
      expect((await DELETE(sameOrigin())).status).toBe(409)
      await expectIntact()
      await db.update(mediaVersions).set({ visibility: "private" }).where(eq(mediaVersions.id, created.versionId))
      await db.update(mediaAssets).set({ visibility: "public" }).where(eq(mediaAssets.id, created.assetId))
      expect((await DELETE(sameOrigin())).status).toBe(409)
      await expectIntact()
      await db.update(mediaAssets).set({ visibility: "private", currentVersionId: created.versionId }).where(eq(mediaAssets.id, created.assetId))
      expect((await DELETE(sameOrigin())).status).toBe(409)
      await expectIntact()
      await db.update(mediaAssets).set({ currentVersionId: null }).where(eq(mediaAssets.id, created.assetId))
      const [sibling] = await db.insert(mediaVersions).values({ assetId: created.assetId, mimeType: "image/png", byteSize: 1, sha256: "1".repeat(64), visibility: "private", status: "uploading" }).returning({ id: mediaVersions.id })
      siblingId = sibling.id
      expect((await DELETE(sameOrigin())).status).toBe(409)
      await expectIntact()
      expect(await db.select({ id: mediaVersions.id }).from(mediaVersions).where(eq(mediaVersions.id, siblingId))).toHaveLength(1)
      await db.delete(mediaVersions).where(eq(mediaVersions.id, siblingId))
      siblingId = undefined
      const results = await Promise.all([DELETE(sameOrigin()), DELETE(sameOrigin())])
      expect(results.map((response) => response.status)).toEqual([200, 200])
      expect((await DELETE(sameOrigin())).status).toBe(200)
      expect((await getFile(new Request(fileUrl))).status).toBe(404)
      expect(await db.select({ id: mediaAssets.id }).from(mediaAssets).where(eq(mediaAssets.id, created.assetId))).toHaveLength(0)
      expect(await db.select({ id: mediaVersions.id }).from(mediaVersions).where(eq(mediaVersions.id, created.versionId))).toHaveLength(0)
      expect(await db.select({ index: mediaChunks.chunkIndex }).from(mediaChunks).where(eq(mediaChunks.versionId, created.versionId))).toHaveLength(0)
    } finally {
      if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV
      else process.env.VERCEL_ENV = originalVercelEnv
      vi.mocked(isAdminAuthenticated).mockReset().mockResolvedValue(true)
      await db.delete(mediaReferences).where(eq(mediaReferences.id, created.referenceId))
      await db.delete(mediaChunks).where(eq(mediaChunks.versionId, created.versionId))
      await db.update(mediaAssets).set({ currentVersionId: null }).where(eq(mediaAssets.id, created.assetId))
      if (siblingId) await db.delete(mediaVersions).where(eq(mediaVersions.id, siblingId))
      await db.delete(mediaVersions).where(eq(mediaVersions.id, created.versionId))
      await db.delete(mediaAssets).where(eq(mediaAssets.id, created.assetId))
    }
  }, 60000)

  it.each([["mp4", "video/mp4"], ["webm", "video/webm"]])("stores and reads a private %s test video in chunks", async (extension, mime) => {
    const { getStagingMediaDb } = await import("./db/staging-media")
    const { GET, HEAD } = await import("@/app/api/admin/staging-media/file/route")
    const db = await getStagingMediaDb()
    const bytes = readFileSync(join(process.cwd(), "lib", `staging-video-test.${extension}`))
    const metadata = await probeStagingVideo(bytes, mime)
    const sha256 = createHash("sha256").update(bytes).digest("hex")
    const created = await db.transaction(async (tx) => {
      const [asset] = await tx.insert(mediaAssets).values({ name: `integration-test.${extension}`, visibility: "private" }).returning({ id: mediaAssets.id })
      const [version] = await tx.insert(mediaVersions).values({ assetId: asset.id, mimeType: mime, byteSize: bytes.length, sha256, visibility: "private", status: "ready", width: metadata.width, height: metadata.height, durationMs: metadata.durationMs }).returning({ id: mediaVersions.id })
      for (let offset = 0; offset < bytes.length; offset += STAGING_CHUNK_LIMIT) {
        await tx.insert(mediaChunks).values({ versionId: version.id, chunkIndex: offset / STAGING_CHUNK_LIMIT, data: bytes.subarray(offset, offset + STAGING_CHUNK_LIMIT) })
      }
      return { assetId: asset.id, versionId: version.id }
    })
    const url = `http://localhost:3000/api/admin/staging-media/file?id=${created.versionId}`
    try {
      const head = await HEAD(new Request(url, { method: "HEAD" }))
      expect(head.status).toBe(200)
      expect(head.headers.get("content-length")).toBe(String(bytes.length))
      expect(head.headers.get("cache-control")).toContain("private")
      const responses = await Promise.all([
        GET(new Request(url)),
        GET(new Request(url, { headers: { Range: "bytes=100-199" } })),
        GET(new Request(url, { headers: { Range: "bytes=-128" } })),
      ])
      expect(responses.map((response) => response.status)).toEqual([200, 206, 206])
      const bodies = await Promise.all(responses.map(async (response) => Buffer.from(await response.arrayBuffer())))
      expect(bodies[0]).toEqual(bytes)
      expect(bodies[1]).toEqual(bytes.subarray(100, 200))
      expect(bodies[2]).toEqual(bytes.subarray(-128))
      const invalid = await GET(new Request(url, { headers: { Range: `bytes=${bytes.length}-` } }))
      expect(invalid.status).toBe(416)
    } finally {
      await db.transaction(async (tx) => {
        await tx.delete(mediaChunks).where(eq(mediaChunks.versionId, created.versionId))
        await tx.delete(mediaVersions).where(eq(mediaVersions.id, created.versionId))
        await tx.delete(mediaAssets).where(eq(mediaAssets.id, created.assetId))
      })
      expect(await db.select({ id: mediaAssets.id }).from(mediaAssets).where(eq(mediaAssets.id, created.assetId))).toHaveLength(0)
      expect(await db.select({ id: mediaVersions.id }).from(mediaVersions).where(eq(mediaVersions.id, created.versionId))).toHaveLength(0)
      expect((await GET(new Request(url))).status).toBe(404)
    }
  }, 60000)
})
