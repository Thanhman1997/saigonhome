import { and, count, desc, eq, gt, sum } from "drizzle-orm"
import { NextResponse } from "next/server"
import { isAdminAuthenticated } from "@/lib/admin-auth"
import { getStagingMediaDb, stagingMediaEnabled } from "@/lib/db/staging-media"
import { mediaAssets, mediaChunks, mediaReferences, mediaVersions } from "@/lib/db/media-storage-schema"
import { assembleStagingImage, STAGING_CHUNK_LIMIT, STAGING_IMAGE_LIMIT, validateStagingImage } from "@/lib/staging-media-validation"

export const runtime = "nodejs"
const MAX_TOTAL_BYTES = 64 * 1024 * 1024
const SESSION_MS = 60 * 60 * 1000
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const mimeTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])

function sameOrigin(request: Request) {
  try { return new URL(request.headers.get("origin") ?? "").origin === new URL(request.url).origin } catch { return false }
}

async function authorize(request: Request) {
  if (!stagingMediaEnabled()) return NextResponse.json({ error: "Not found" }, { status: 404 })
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (request.method !== "GET" && !sameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 })
  return null
}

async function limitedBody(request: Request, limit: number) {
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

export async function GET(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  try {
    const db = await getStagingMediaDb()
    const files = await db.select({ id: mediaVersions.id, name: mediaAssets.name, size: mediaVersions.byteSize, type: mediaVersions.mimeType, createdAt: mediaVersions.createdAt }).from(mediaVersions).innerJoin(mediaAssets, eq(mediaVersions.assetId, mediaAssets.id)).where(and(eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "private"))).orderBy(desc(mediaVersions.createdAt)).limit(100)
    return NextResponse.json({ files }, { headers: { "Cache-Control": "private, no-store" } })
  } catch { return NextResponse.json({ error: "Staging storage unavailable" }, { status: 503 }) }
}

export async function POST(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  try {
    const data = JSON.parse((await limitedBody(request, 4096)).toString("utf8")) as Record<string, unknown>
    if (typeof data.name !== "string" || !data.name.trim() || data.name.length > 255 || typeof data.type !== "string" || !mimeTypes.has(data.type) || typeof data.size !== "number" || !Number.isSafeInteger(data.size) || data.size < 1 || data.size > STAGING_IMAGE_LIMIT || typeof data.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(data.sha256)) {
      return NextResponse.json({ error: "Invalid image details" }, { status: 400 })
    }
    const { name, type, size, sha256 } = data as { name: string; type: string; size: number; sha256: string }
    const db = await getStagingMediaDb()
    const result = await db.transaction(async (tx) => {
      const [usage] = await tx.select({ bytes: sum(mediaVersions.byteSize), sessions: count() }).from(mediaVersions)
      if (Number(usage.bytes ?? 0) + size > MAX_TOTAL_BYTES || Number(usage.sessions) >= 100) throw new Error("Staging storage limit reached")
      const [active] = await tx.select({ value: count() }).from(mediaVersions).where(and(eq(mediaVersions.status, "uploading"), gt(mediaVersions.expiresAt, new Date())))
      if (active.value >= 4) throw new Error("Too many active uploads")
      const [asset] = await tx.insert(mediaAssets).values({ name: name.trim(), visibility: "private" }).returning({ id: mediaAssets.id })
      const [version] = await tx.insert(mediaVersions).values({ assetId: asset.id, mimeType: type, byteSize: size, sha256, visibility: "private", status: "uploading", expiresAt: new Date(Date.now() + SESSION_MS) }).returning({ id: mediaVersions.id })
      return version
    }, { isolationLevel: "serializable" })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    return NextResponse.json({ error: "Unable to start upload; check staging limits or try again" }, { status: 503 })
  }
}

export async function PUT(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  const url = new URL(request.url)
  const id = url.searchParams.get("id") ?? ""
  const rawIndex = url.searchParams.get("index") ?? ""
  if (!uuid.test(id) || !/^(0|[1-9]\d*)$/.test(rawIndex)) return NextResponse.json({ error: "Invalid upload" }, { status: 400 })
  const index = Number(rawIndex)
  if (!Number.isSafeInteger(index) || index >= Math.ceil(STAGING_IMAGE_LIMIT / STAGING_CHUNK_LIMIT)) return NextResponse.json({ error: "Invalid chunk" }, { status: 400 })
  let bytes: Buffer
  try { bytes = await limitedBody(request, STAGING_CHUNK_LIMIT) } catch { return NextResponse.json({ error: "Invalid chunk" }, { status: 400 }) }
  try {
    const db = await getStagingMediaDb()
    const outcome = await db.transaction(async (tx) => {
      const [version] = await tx.select().from(mediaVersions).where(eq(mediaVersions.id, id)).for("update")
      if (!version || version.status !== "uploading" || !version.expiresAt || version.expiresAt <= new Date()) return "expired"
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

export async function DELETE(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!uuid.test(id)) return NextResponse.json({ error: "Invalid upload" }, { status: 400 })
  try {
    const db = await getStagingMediaDb()
    const outcome = await db.transaction(async (tx) => {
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
      return "cancelled"
    })
    if (outcome === "protected") return NextResponse.json({ error: "This upload cannot be cancelled" }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Unable to cancel upload" }, { status: 503 })
  }
}

export async function PATCH(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!uuid.test(id)) return NextResponse.json({ error: "Invalid upload" }, { status: 400 })
  try {
    const db = await getStagingMediaDb()
    const result = await db.transaction(async (tx) => {
      const [version] = await tx.select().from(mediaVersions).where(eq(mediaVersions.id, id)).for("update")
      if (!version) throw new Error("Invalid upload")
      if (version.status === "ready") return { id: version.id }
      if (version.status !== "uploading" || !version.expiresAt || version.expiresAt <= new Date()) throw new Error("Upload expired")
      const chunks = await tx.select({ index: mediaChunks.chunkIndex, data: mediaChunks.data }).from(mediaChunks).where(eq(mediaChunks.versionId, id)).orderBy(mediaChunks.chunkIndex)
      const bytes = assembleStagingImage(chunks, version.byteSize, version.sha256)
      const image = await validateStagingImage(bytes, version.mimeType)
      await tx.update(mediaVersions).set({ status: "ready", width: image.width, height: image.height, expiresAt: null }).where(eq(mediaVersions.id, id))
      await tx.update(mediaAssets).set({ currentVersionId: id, updatedAt: new Date() }).where(eq(mediaAssets.id, version.assetId))
      return { id }
    })
    return NextResponse.json(result)
  } catch { return NextResponse.json({ error: "Image validation failed or upload expired" }, { status: 400 }) }
}
