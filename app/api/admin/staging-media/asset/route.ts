import { and, count, eq } from "drizzle-orm"
import { NextResponse } from "next/server"
import { isAdminAuthenticated } from "@/lib/admin-auth"
import { getStagingMediaDb, stagingMediaEnabled } from "@/lib/db/staging-media"
import { mediaAssets, mediaChunks, mediaReferences, mediaVersions } from "@/lib/db/media-storage-schema"

export const runtime = "nodejs"
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function DELETE(request: Request) {
  if (!stagingMediaEnabled()) return NextResponse.json({ error: "Not found" }, { status: 404 })
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    if (new URL(request.headers.get("origin") ?? "").origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 })
    }
  } catch {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 })
  }

  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!uuid.test(id)) return NextResponse.json({ error: "Invalid image" }, { status: 400 })
  try {
    const db = await getStagingMediaDb()
    const outcome = await db.transaction(async (tx) => {
      const [lookup] = await tx.select({ assetId: mediaVersions.assetId }).from(mediaVersions).where(eq(mediaVersions.id, id))
      if (!lookup) return "missing"
      const [asset] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, lookup.assetId)).for("update")
      const [version] = await tx.select().from(mediaVersions).where(eq(mediaVersions.id, id)).for("update")
      if (!asset || !version) return "missing"
      if (asset.visibility !== "private" || asset.currentVersionId !== id || version.visibility !== "private" || version.status !== "ready") return "protected"
      const [versions] = await tx.select({ value: count() }).from(mediaVersions).where(eq(mediaVersions.assetId, asset.id))
      const [references] = await tx.select({ value: count() }).from(mediaReferences).where(eq(mediaReferences.assetId, asset.id))
      if (versions.value !== 1 || references.value !== 0) return "protected"
      await tx.update(mediaAssets).set({ currentVersionId: null }).where(and(eq(mediaAssets.id, asset.id), eq(mediaAssets.currentVersionId, id)))
      await tx.delete(mediaChunks).where(eq(mediaChunks.versionId, id))
      await tx.delete(mediaVersions).where(eq(mediaVersions.id, id))
      await tx.delete(mediaAssets).where(eq(mediaAssets.id, asset.id))
      return "deleted"
    })
    if (outcome === "missing") return NextResponse.json({ error: "Image not found" }, { status: 404 })
    if (outcome === "protected") return NextResponse.json({ error: "Image is referenced or has additional versions and cannot be deleted" }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Unable to delete staging image" }, { status: 503 })
  }
}
