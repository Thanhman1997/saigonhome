import { and, count, eq, gt, lt, sum } from "drizzle-orm"
import { NextResponse } from "next/server"
import { isAdminAuthenticated } from "@/lib/admin-auth"
import { db } from "@/lib/db"
import { mediaAssets, mediaChunks, mediaReferences, mediaVersions, websiteMediaUploads } from "@/lib/db/media-storage-schema"
import { assembleStagingImage, STAGING_CHUNK_LIMIT, STAGING_IMAGE_LIMIT, validateStagingImage } from "@/lib/staging-media-validation"
import { probeStagingVideo } from "@/lib/staging-video-probe"
import { WEBSITE_VIDEO_LIMIT } from "@/lib/website-video"

export const runtime = "nodejs"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm"])
const STORAGE_LIMIT = 256 * 1024 * 1024
const SESSION_MS = 60 * 60 * 1000

async function authorize(request: Request) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const origin = new URL(request.headers.get("origin") ?? "").origin
    const configured = [process.env.NEXT_PUBLIC_SITE_URL, process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.PREVIEW_SITE_URL]
    if (process.env.VERCEL_ENV !== "production") configured.push(process.env.VERCEL_BRANCH_URL, process.env.V0_RUNTIME_URL, process.env.V0_DEV_APP_URL, process.env.V0_BUILD_URL, process.env.V0_SANDBOX_URL)
    const trusted = configured.filter((value): value is string => Boolean(value)).map((value) => {
      try { return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).origin } catch { return "" }
    })
    const requestUrl = new URL(request.url)
    const local = process.env.NODE_ENV !== "production" && requestUrl.hostname === "localhost" && requestUrl.origin === origin
    if (!trusted.includes(origin) && !local) throw new Error()
  } catch { return NextResponse.json({ error: "Invalid request origin" }, { status: 403 }) }
  return null
}

async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader()
  if (!reader) throw new Error("Empty request")
  const parts: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) { await reader.cancel(); throw new Error("Request too large") }
    parts.push(value)
  }
  return Buffer.concat(parts, size)
}

export async function POST(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  let data: Record<string, unknown>
  try { data = JSON.parse((await readBody(request, 4096)).toString("utf8")) } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }) }
  if (!data || typeof data.name !== "string" || !data.name.trim() || data.name.length > 255 || typeof data.type !== "string" || !MIME_TYPES.has(data.type) || typeof data.size !== "number" || !Number.isSafeInteger(data.size) || data.size < 1 || data.size > (data.type.startsWith("video/") ? WEBSITE_VIDEO_LIMIT : STAGING_IMAGE_LIMIT) || typeof data.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(data.sha256)) {
    return NextResponse.json({ error: "Invalid image details" }, { status: 400 })
  }
  const { name, type, size, sha256 } = data as { name: string; type: string; size: number; sha256: string }
  try {
    await db.transaction(async (tx) => {
      const expired = await tx.select({ id: mediaVersions.id }).from(mediaVersions).innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id)).where(and(eq(mediaVersions.status, "uploading"), eq(mediaVersions.visibility, "private"), lt(mediaVersions.expiresAt, new Date()))).limit(10).for("update")
      for (const entry of expired) {
        const [version] = await tx.select().from(mediaVersions).where(eq(mediaVersions.id, entry.id))
        if (!version || version.status !== "uploading" || version.visibility !== "private") continue
        const [asset] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, version.assetId)).for("update")
        if (!asset || asset.visibility !== "private" || asset.currentVersionId !== null) continue
        const [versions] = await tx.select({ value: count() }).from(mediaVersions).where(eq(mediaVersions.assetId, asset.id))
        const [references] = await tx.select({ value: count() }).from(mediaReferences).where(eq(mediaReferences.assetId, asset.id))
        if (versions.value !== 1 || references.value !== 0) continue
        await tx.delete(mediaChunks).where(eq(mediaChunks.versionId, version.id))
        await tx.delete(mediaVersions).where(eq(mediaVersions.id, version.id))
        await tx.delete(mediaAssets).where(eq(mediaAssets.id, asset.id))
        await tx.delete(websiteMediaUploads).where(eq(websiteMediaUploads.versionId, version.id))
      }
    })
    const result = await db.transaction(async (tx) => {
      const [usage] = await tx.select({ bytes: sum(mediaVersions.byteSize), sessions: count() }).from(mediaVersions)
      if (Number(usage.bytes ?? 0) + size > STORAGE_LIMIT || usage.sessions >= 1000) throw new Error("Storage limit reached")
      const [active] = await tx.select({ value: count() }).from(mediaVersions).where(and(eq(mediaVersions.status, "uploading"), gt(mediaVersions.expiresAt, new Date())))
      if (active.value >= 4) throw new Error("Too many active uploads")
      const [asset] = await tx.insert(mediaAssets).values({ name: name.trim(), visibility: "private" }).returning({ id: mediaAssets.id })
      const [version] = await tx.insert(mediaVersions).values({ assetId: asset.id, mimeType: type, byteSize: size, sha256, visibility: "private", status: "uploading", expiresAt: new Date(Date.now() + SESSION_MS) }).returning({ id: mediaVersions.id })
      await tx.insert(websiteMediaUploads).values({ versionId: version.id })
      return version
    }, { isolationLevel: "serializable" })
    return NextResponse.json(result, { status: 201 })
  } catch { return NextResponse.json({ error: "Cannot start upload. Storage may be full; please try again." }, { status: 503 }) }
}

export async function PUT(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  const url = new URL(request.url)
  const id = url.searchParams.get("id") ?? ""
  const rawIndex = url.searchParams.get("index") ?? ""
  if (!UUID.test(id) || !/^(0|[1-9]\d*)$/.test(rawIndex)) return NextResponse.json({ error: "Invalid upload" }, { status: 400 })
  const index = Number(rawIndex)
  if (!Number.isSafeInteger(index) || index >= Math.ceil(WEBSITE_VIDEO_LIMIT / STAGING_CHUNK_LIMIT)) return NextResponse.json({ error: "Invalid chunk" }, { status: 400 })
  let bytes: Buffer
  try { bytes = await readBody(request, STAGING_CHUNK_LIMIT) } catch { return NextResponse.json({ error: "Invalid chunk" }, { status: 400 }) }
  try {
    const outcome = await db.transaction(async (tx) => {
      const [upload] = await tx.select({ id: websiteMediaUploads.versionId }).from(websiteMediaUploads).where(eq(websiteMediaUploads.versionId, id))
      if (!upload) return "expired"
      const [version] = await tx.select().from(mediaVersions).where(eq(mediaVersions.id, id)).for("update")
      if (!version || version.visibility !== "private" || version.status !== "uploading" || !version.expiresAt || version.expiresAt <= new Date()) return "expired"
      const chunks = Math.ceil(version.byteSize / STAGING_CHUNK_LIMIT)
      const expected = index === chunks - 1 ? version.byteSize - index * STAGING_CHUNK_LIMIT : STAGING_CHUNK_LIMIT
      if (index >= chunks || bytes.length !== expected) return "invalid"
      const [existing] = await tx.select({ data: mediaChunks.data }).from(mediaChunks).where(and(eq(mediaChunks.versionId, id), eq(mediaChunks.chunkIndex, index)))
      if (existing) return existing.data.equals(bytes) ? "ok" : "conflict"
      await tx.insert(mediaChunks).values({ versionId: id, chunkIndex: index, data: bytes })
      return "ok"
    })
    if (outcome !== "ok") return NextResponse.json({ error: `Upload ${outcome}` }, { status: outcome === "conflict" ? 409 : 400 })
    return NextResponse.json({ ok: true })
  } catch { return NextResponse.json({ error: "Chunk upload failed" }, { status: 503 }) }
}

export async function PATCH(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid upload" }, { status: 400 })
  try {
    const result = await db.transaction(async (tx) => {
      const [upload] = await tx.select({ id: websiteMediaUploads.versionId }).from(websiteMediaUploads).where(eq(websiteMediaUploads.versionId, id))
      if (!upload) throw new Error("Invalid upload")
      const [version] = await tx.select().from(mediaVersions).where(eq(mediaVersions.id, id)).for("update")
      if (!version) throw new Error("Invalid upload")
      const isVideo = version.mimeType === "video/mp4" || version.mimeType === "video/webm"
      if (version.status === "ready" && version.visibility === "public") return { id, isVideo }
      if (version.visibility !== "private" || version.status !== "uploading" || !version.expiresAt || version.expiresAt <= new Date()) throw new Error("Upload expired")
      const chunks = await tx.select({ index: mediaChunks.chunkIndex, data: mediaChunks.data }).from(mediaChunks).where(eq(mediaChunks.versionId, id)).orderBy(mediaChunks.chunkIndex)
      const bytes = assembleStagingImage(chunks, version.byteSize, version.sha256, isVideo ? WEBSITE_VIDEO_LIMIT : STAGING_IMAGE_LIMIT)
      const metadata = isVideo ? await probeStagingVideo(bytes, version.mimeType, WEBSITE_VIDEO_LIMIT) : await validateStagingImage(bytes, version.mimeType)
      await tx.update(mediaVersions).set({ status: "ready", visibility: "public", width: metadata.width, height: metadata.height, durationMs: "durationMs" in metadata ? metadata.durationMs : null, expiresAt: null }).where(eq(mediaVersions.id, id))
      await tx.update(mediaAssets).set({ currentVersionId: id, visibility: "public", updatedAt: new Date() }).where(eq(mediaAssets.id, version.assetId))
      return { id, isVideo }
    })
    return NextResponse.json({ ...result, url: `/api/${result.isVideo ? "video" : "image"}?id=${result.id}` })
  } catch { return NextResponse.json({ error: "Media validation failed or upload expired" }, { status: 400 }) }
}

export async function DELETE(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!UUID.test(id)) return NextResponse.json({ error: "Invalid upload" }, { status: 400 })
  try {
    const outcome = await db.transaction(async (tx) => {
      const [upload] = await tx.select({ id: websiteMediaUploads.versionId }).from(websiteMediaUploads).where(eq(websiteMediaUploads.versionId, id))
      if (!upload) return "missing"
      const [version] = await tx.select().from(mediaVersions).where(eq(mediaVersions.id, id)).for("update")
      if (!version) return "missing"
      if (version.status !== "uploading" || version.visibility !== "private") return "protected"
      const [asset] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, version.assetId)).for("update")
      if (!asset || asset.visibility !== "private" || asset.currentVersionId !== null) return "protected"
      const [versions] = await tx.select({ value: count() }).from(mediaVersions).where(eq(mediaVersions.assetId, asset.id))
      const [references] = await tx.select({ value: count() }).from(mediaReferences).where(eq(mediaReferences.assetId, asset.id))
      if (versions.value !== 1 || references.value !== 0) return "protected"
      await tx.delete(mediaChunks).where(eq(mediaChunks.versionId, id))
      await tx.delete(mediaVersions).where(eq(mediaVersions.id, id))
      await tx.delete(mediaAssets).where(eq(mediaAssets.id, asset.id))
      await tx.delete(websiteMediaUploads).where(eq(websiteMediaUploads.versionId, id))
      return "cancelled"
    })
    if (outcome === "protected") return NextResponse.json({ error: "This upload cannot be cancelled" }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch { return NextResponse.json({ error: "Unable to cancel upload" }, { status: 503 }) }
}
