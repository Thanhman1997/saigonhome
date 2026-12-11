import { and, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { mediaAssets, mediaChunks, mediaVersions, websiteMediaUploads } from "@/lib/db/media-storage-schema"
import { STAGING_CHUNK_LIMIT, STAGING_IMAGE_LIMIT } from "@/lib/staging-media-validation"

export const runtime = "nodejs"
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])

async function serve(request: Request, head: boolean) {
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!UUID.test(id)) return new Response(null, { status: 404 })
  try {
    const [version] = await db.select({ id: mediaVersions.id, mimeType: mediaVersions.mimeType, byteSize: mediaVersions.byteSize, sha256: mediaVersions.sha256 }).from(mediaVersions).innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id)).innerJoin(mediaAssets, eq(mediaVersions.assetId, mediaAssets.id)).where(and(eq(mediaVersions.id, id), eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "public"), eq(mediaAssets.visibility, "public"))).limit(1)
    if (!version || !IMAGE_TYPES.has(version.mimeType) || version.byteSize < 1 || version.byteSize > STAGING_IMAGE_LIMIT) return new Response(null, { status: 404 })
    const etag = `"${version.sha256}"`
    const headers = new Headers({ "Content-Type": version.mimeType, "Content-Length": String(version.byteSize), "Cache-Control": "public, max-age=31536000, immutable, no-transform", "X-Content-Type-Options": "nosniff", ETag: etag })
    if (request.headers.get("if-none-match")?.split(",").map((value) => value.trim()).includes(etag)) return new Response(null, { status: 304, headers })
    if (head) return new Response(null, { headers })
    let index = 0
    const total = Math.ceil(version.byteSize / STAGING_CHUNK_LIMIT)
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (request.signal.aborted || index >= total) { controller.close(); return }
        try {
          const [chunk] = await db.select({ data: mediaChunks.data }).from(mediaChunks).where(and(eq(mediaChunks.versionId, id), eq(mediaChunks.chunkIndex, index)))
          const expected = index === total - 1 ? version.byteSize - index * STAGING_CHUNK_LIMIT : STAGING_CHUNK_LIMIT
          if (!chunk || chunk.data.length !== expected) throw new Error("Image data unavailable")
          index++
          controller.enqueue(new Uint8Array(chunk.data))
        } catch (error) { controller.error(error) }
      },
    })
    return new Response(stream, { headers })
  } catch { return new Response(null, { status: 503 }) }
}

export function GET(request: Request) { return serve(request, false) }
export function HEAD(request: Request) { return serve(request, true) }
