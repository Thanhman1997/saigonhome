import "server-only"
import { and, desc, eq, ilike } from "drizzle-orm"
import { db } from "@/lib/db"
import { mediaAssets, mediaVersions, websiteMediaUploads } from "@/lib/db/media-storage-schema"

export async function listWebsiteImages(search = "") {
  const term = search.trim().slice(0, 100).replace(/[\\%_]/g, "\\$&")
  const rows = await db.select({ id: mediaVersions.id, name: mediaAssets.name, size: mediaVersions.byteSize, contentType: mediaVersions.mimeType, createdAt: mediaVersions.createdAt }).from(mediaVersions).innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id)).innerJoin(mediaAssets, and(eq(mediaVersions.assetId, mediaAssets.id), eq(mediaAssets.currentVersionId, mediaVersions.id))).where(and(eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "public"), eq(mediaAssets.visibility, "public"), term ? ilike(mediaAssets.name, `%${term}%`) : undefined)).orderBy(desc(mediaVersions.createdAt)).limit(500)
  return rows.map((row) => ({ url: `/api/image?id=${row.id}`, pathname: row.name, size: row.size, uploadedAt: row.createdAt.toISOString(), contentType: row.contentType }))
}
