import { and, eq } from "drizzle-orm"
import { db } from "@/lib/db"
import { mediaAssets, mediaChunks, mediaVersions, websiteMediaUploads } from "@/lib/db/media-storage-schema"
import { parseMediaRange } from "@/lib/media-range"
import { STAGING_CHUNK_LIMIT } from "@/lib/staging-media-validation"
import { getWebsiteVideoId, WEBSITE_VIDEO_LIMIT } from "@/lib/website-video"

export const runtime = "nodejs"

async function serve(request: Request, head: boolean) {
  const url = new URL(request.url)
  const id = getWebsiteVideoId(`${url.pathname}${url.search}`)
  if (!id) return new Response(null, { status: 404 })
  try {
    const [video] = await db.select({ mimeType: mediaVersions.mimeType, byteSize: mediaVersions.byteSize, sha256: mediaVersions.sha256 }).from(mediaVersions)
      .innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id))
      .innerJoin(mediaAssets, eq(mediaAssets.id, mediaVersions.assetId))
      .where(and(eq(mediaVersions.id, id), eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "public"), eq(mediaAssets.visibility, "public"))).limit(1)
    if (!video || !["video/mp4", "video/webm"].includes(video.mimeType) || video.byteSize < 1 || video.byteSize > WEBSITE_VIDEO_LIMIT) return new Response(null, { status: 404 })
    const etag = `"${video.sha256}"`
    const headers = new Headers({ "Content-Type": video.mimeType, "Cache-Control": "public, max-age=31536000, immutable, no-transform", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", ETag: etag })
    if (request.headers.get("if-none-match")?.split(",").map((value) => value.trim()).includes(etag)) return new Response(null, { status: 304, headers })
    const rangeHeader = !head && (!request.headers.has("if-range") || request.headers.get("if-range") === etag) ? request.headers.get("range") : null
    const range = parseMediaRange(rangeHeader, video.byteSize)
    if (range.kind === "unsatisfiable") {
      headers.set("Content-Range", `bytes */${video.byteSize}`)
      return new Response(null, { status: 416, headers })
    }
    const start = range.kind === "partial" ? range.range.start : 0
    const end = range.kind === "partial" ? range.range.end : video.byteSize - 1
    headers.set("Content-Length", String(end - start + 1))
    if (range.kind === "partial") headers.set("Content-Range", `bytes ${start}-${end}/${video.byteSize}`)
    if (head) return new Response(null, { headers })
    let index = Math.floor(start / STAGING_CHUNK_LIMIT)
    const last = Math.floor(end / STAGING_CHUNK_LIMIT)
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (request.signal.aborted || index > last) { controller.close(); return }
        try {
          const [chunk] = await db.select({ data: mediaChunks.data }).from(mediaChunks).where(and(eq(mediaChunks.versionId, id), eq(mediaChunks.chunkIndex, index)))
          const expected = Math.min(STAGING_CHUNK_LIMIT, video.byteSize - index * STAGING_CHUNK_LIMIT)
          if (!chunk || chunk.data.length !== expected) throw new Error("Video data unavailable")
          const base = index * STAGING_CHUNK_LIMIT
          const from = Math.max(start - base, 0)
          const to = Math.min(end - base + 1, chunk.data.length)
          index++
          controller.enqueue(new Uint8Array(chunk.data.subarray(from, to)))
        } catch (error) { controller.error(error) }
      },
    })
    return new Response(stream, { status: range.kind === "partial" ? 206 : 200, headers })
  } catch { return new Response(null, { status: 503 }) }
}

export function GET(request: Request) { return serve(request, false) }
export function HEAD(request: Request) { return serve(request, true) }
