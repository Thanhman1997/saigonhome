import { and, eq } from "drizzle-orm"
import { isAdminAuthenticated } from "@/lib/admin-auth"
import { getStagingMediaDb, stagingMediaEnabled } from "@/lib/db/staging-media"
import { mediaChunks, mediaVersions } from "@/lib/db/media-storage-schema"
import { parseMediaRange } from "@/lib/media-range"
import { STAGING_CHUNK_LIMIT } from "@/lib/staging-media-validation"

export const runtime = "nodejs"
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function serve(request: Request, head: boolean) {
  if (!stagingMediaEnabled()) return new Response(null, { status: 404 })
  if (!(await isAdminAuthenticated())) return new Response(null, { status: 401 })
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!uuid.test(id)) return new Response(null, { status: 404 })
  try {
    const db = await getStagingMediaDb()
    const [version] = await db.select().from(mediaVersions).where(and(eq(mediaVersions.id, id), eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "private")))
    if (!version) return new Response(null, { status: 404 })
    const etag = `"${version.sha256}"`
    const headers = new Headers({ "Content-Type": version.mimeType, "Cache-Control": "private, no-store, no-transform", "X-Content-Type-Options": "nosniff", "Accept-Ranges": "bytes", ETag: etag })
    if (request.headers.get("if-none-match")?.split(",").map((v) => v.trim()).includes(etag)) return new Response(null, { status: 304, headers })
    const rangeHeader = !head && (!request.headers.has("if-range") || request.headers.get("if-range") === etag) ? request.headers.get("range") : null
    const range = parseMediaRange(rangeHeader, version.byteSize)
    if (range.kind === "unsatisfiable") {
      headers.set("Content-Range", `bytes */${version.byteSize}`)
      return new Response(null, { status: 416, headers })
    }
    const start = range.kind === "partial" ? range.range.start : 0
    const end = range.kind === "partial" ? range.range.end : version.byteSize - 1
    headers.set("Content-Length", String(end - start + 1))
    if (range.kind === "partial") headers.set("Content-Range", `bytes ${start}-${end}/${version.byteSize}`)
    if (head) return new Response(null, { headers })
    let index = Math.floor(start / STAGING_CHUNK_LIMIT)
    const last = Math.floor(end / STAGING_CHUNK_LIMIT)
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (request.signal.aborted || index > last) { controller.close(); return }
        try {
          const [chunk] = await db.select({ data: mediaChunks.data }).from(mediaChunks).where(and(eq(mediaChunks.versionId, id), eq(mediaChunks.chunkIndex, index)))
          if (!chunk) throw new Error("Media chunk missing")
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
