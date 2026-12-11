import "server-only"
import { and, desc, eq, ilike, inArray } from "drizzle-orm"
import { db } from "@/lib/db"
import { mediaAssets, mediaVersions, websiteMediaUploads } from "@/lib/db/media-storage-schema"

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const
const MEDIA_TYPES = [...IMAGE_TYPES, "video/mp4", "video/webm"] as const
type WebsiteMediaType = (typeof MEDIA_TYPES)[number]

async function listWebsiteMediaByTypes(search: string, types: readonly WebsiteMediaType[]) {
  const term = search.trim().slice(0, 100).replace(/[\\%_]/g, "\\$&")
  return db.select({ id: mediaVersions.id, name: mediaAssets.name, size: mediaVersions.byteSize, contentType: mediaVersions.mimeType, createdAt: mediaVersions.createdAt }).from(mediaVersions).innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id)).innerJoin(mediaAssets, and(eq(mediaVersions.assetId, mediaAssets.id), eq(mediaAssets.currentVersionId, mediaVersions.id))).where(and(eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "public"), eq(mediaAssets.visibility, "public"), inArray(mediaVersions.mimeType, [...types]), term ? ilike(mediaAssets.name, `%${term}%`) : undefined)).orderBy(desc(mediaVersions.createdAt)).limit(500)
}

function toWebsiteMediaUrl(id: string, contentType: string) {
  return `/api/${contentType.startsWith("video/") ? "video" : "image"}?id=${id}`
}

export async function listWebsiteImages(search = "") {
  const rows = await listWebsiteMediaByTypes(search, IMAGE_TYPES)
  return rows.map((row) => ({ url: toWebsiteMediaUrl(row.id, row.contentType), pathname: row.name, size: row.size, uploadedAt: row.createdAt.toISOString(), contentType: row.contentType }))
}

export async function listWebsiteMedia(search = "") {
  const rows = await listWebsiteMediaByTypes(search, MEDIA_TYPES)
  return rows.map((row) => ({ url: toWebsiteMediaUrl(row.id, row.contentType), pathname: row.name, size: row.size, uploadedAt: row.createdAt.toISOString(), contentType: row.contentType }))
}
