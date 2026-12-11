"use server"

import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { siteContent } from "@/lib/db/schema"
import { assertAdmin } from "@/lib/admin-auth"
import { getYouTubeVideoId } from "@/lib/youtube"
import { getWebsiteVideoId } from "@/lib/website-video"
import { mediaAssets, mediaReferences, mediaVersions, websiteMediaUploads } from "@/lib/db/media-storage-schema"

function getWebsiteImageId(value: string | null) {
  if (!value) return null
  const match = /^\/api\/image\?id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(value)
  return match?.[1] ?? null
}

function isValidThumbnailUrl(value: string | null) {
  if (!value) return true
  if (value.length > 2048) return false
  if (value.startsWith("/api/image") || value.startsWith("/api/video")) return Boolean(getWebsiteImageId(value))

  if (value.startsWith("/") && !value.startsWith("//")) {
    if (!value.startsWith("/api/media")) return true
    try {
      const parsed = new URL(value, "https://lotus-wellness.invalid")
      const pathname = parsed.searchParams.get("pathname")
      return parsed.pathname === "/api/media"
        && Boolean(pathname?.startsWith("lotus-wellness/"))
        && [...parsed.searchParams.keys()].every((key) => key === "pathname")
    } catch {
      return false
    }
  }

  try {
    const parsed = new URL(value)
    return parsed.protocol === "https:" && !parsed.username && !parsed.password
  } catch {
    return false
  }
}

export async function saveExperienceVideo(config: { videoUrl: string; thumbnailUrl: string | null; aspectRatio: number }) {
  await assertAdmin()
  if (typeof config.videoUrl !== "string" || (config.thumbnailUrl !== null && typeof config.thumbnailUrl !== "string")) {
    throw new Error("Invalid video settings")
  }
  const videoUrl = config.videoUrl.trim()
  const thumbnailUrl = config.thumbnailUrl?.trim() || null
  if (!isValidThumbnailUrl(thumbnailUrl)) throw new Error("Choose a valid thumbnail image")
  const videoId = getWebsiteVideoId(videoUrl)
  const thumbnailId = getWebsiteImageId(thumbnailUrl)
  if ((!getYouTubeVideoId(videoUrl) && !videoId) || !Number.isFinite(config.aspectRatio) || config.aspectRatio <= 0 || config.aspectRatio > 3) {
    throw new Error("Choose a valid uploaded video or YouTube link")
  }

  await db.transaction(async (tx) => {
    let videoReference: { assetId: string; versionId: string } | null = null
    if (videoId) {
      const [video] = await tx.select({ assetId: mediaAssets.id, versionId: mediaVersions.id }).from(mediaVersions)
        .innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id))
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaVersions.assetId))
        .where(and(eq(mediaVersions.id, videoId), eq(mediaAssets.currentVersionId, mediaVersions.id), eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "public"), eq(mediaAssets.visibility, "public"), inArray(mediaVersions.mimeType, ["video/mp4", "video/webm"]))).limit(1)
      if (!video) throw new Error("Uploaded video is unavailable")
      videoReference = video
    }

    let thumbnailReference: { assetId: string; versionId: string } | null = null
    if (thumbnailId) {
      const [image] = await tx.select({ assetId: mediaAssets.id, versionId: mediaVersions.id }).from(mediaVersions)
        .innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id))
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaVersions.assetId))
        .where(and(eq(mediaVersions.id, thumbnailId), eq(mediaAssets.currentVersionId, mediaVersions.id), eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "public"), eq(mediaAssets.visibility, "public"), inArray(mediaVersions.mimeType, ["image/jpeg", "image/png", "image/webp", "image/gif"]))).limit(1)
      if (!image) throw new Error("Selected thumbnail image is unavailable")
      thumbnailReference = image
    }

    const value = JSON.stringify({ videoUrl, thumbnailUrl, aspectRatio: config.aspectRatio })
    await tx.insert(siteContent).values({ key: "experience_video", valueEn: value, valueKo: value, valueVi: value, updatedAt: new Date() }).onConflictDoUpdate({
      target: siteContent.key,
      set: { valueEn: value, valueKo: value, valueVi: value, updatedAt: new Date() },
    })

    for (const [fieldPath, reference] of [["videoUrl", videoReference], ["thumbnailUrl", thumbnailReference]] as const) {
      const where = and(eq(mediaReferences.entityType, "site_content"), eq(mediaReferences.entityId, "experience_video"), eq(mediaReferences.fieldPath, fieldPath))
      if (!reference) {
        await tx.delete(mediaReferences).where(where)
        continue
      }
      await tx.insert(mediaReferences).values({ ...reference, entityType: "site_content", entityId: "experience_video", fieldPath })
        .onConflictDoUpdate({
          target: [mediaReferences.entityType, mediaReferences.entityId, mediaReferences.fieldPath],
          set: { assetId: reference.assetId, versionId: reference.versionId },
        })
    }
  })

  revalidatePath("/admin/video")
  revalidatePath("/admin/media")
  revalidatePath("/")
}

export async function clearExperienceVideo() {
  await assertAdmin()
  await db.transaction(async (tx) => {
    await tx.delete(siteContent).where(eq(siteContent.key, "experience_video"))
    await tx.delete(mediaReferences).where(and(eq(mediaReferences.entityType, "site_content"), eq(mediaReferences.entityId, "experience_video")))
  })
  revalidatePath("/admin/video")
  revalidatePath("/")
}
