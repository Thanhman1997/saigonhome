"use server"

import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/admin-auth"
import { BOOKING_CONTENT_KEY, bookingLocaleSchema, DEFAULT_BOOKING_IMAGE, isBookingImageUrl } from "@/lib/booking-page-content"
import { db } from "@/lib/db"
import { siteContent } from "@/lib/db/schema"
import { mediaAssets, mediaReferences, mediaVersions, websiteMediaUploads } from "@/lib/db/media-storage-schema"

const fields = ["kicker", "title", "intro", "book", "stepsLink", "stepsKicker", "stepsTitle", "step1", "step2", "step3", "note", "imageAlt"] as const

export async function updateBookingPageContent(_previous: { error?: string; success?: boolean } | undefined, formData: FormData) {
  await assertAdmin()
  const localized = {} as Record<"en" | "vi" | "ko", ReturnType<typeof bookingLocaleSchema.parse>>
  for (const locale of ["en", "vi", "ko"] as const) {
    const values = Object.fromEntries(fields.map((field) => [field, formData.get(`${locale}.${field}`)]))
    const result = bookingLocaleSchema.safeParse(values)
    if (!result.success) return { error: `Please complete all ${locale.toUpperCase()} fields within their length limits.` }
    localized[locale] = result.data
  }
  const rawImage = formData.get("imageUrl")
  if (typeof rawImage !== "string") return { error: "Choose a valid image." }
  const imageUrl = rawImage.trim() || DEFAULT_BOOKING_IMAGE
  if (!isBookingImageUrl(imageUrl)) return { error: "Choose a valid image from the media library." }
  const imageId = /^\/api\/image\?id=([0-9a-f-]+)$/i.exec(imageUrl)?.[1]
  try {
    await db.transaction(async (tx) => {
      const [reference] = imageId ? await tx.select({ assetId: mediaAssets.id, versionId: mediaVersions.id }).from(mediaVersions)
        .innerJoin(websiteMediaUploads, eq(websiteMediaUploads.versionId, mediaVersions.id))
        .innerJoin(mediaAssets, eq(mediaAssets.id, mediaVersions.assetId))
        .where(and(eq(mediaVersions.id, imageId), eq(mediaAssets.currentVersionId, mediaVersions.id), eq(mediaVersions.status, "ready"), eq(mediaVersions.visibility, "public"), eq(mediaAssets.visibility, "public"), inArray(mediaVersions.mimeType, ["image/jpeg", "image/png", "image/webp", "image/gif"]))).limit(1) : []
      if (imageId && !reference) throw new Error("Selected image is unavailable.")
      const values = { valueEn: JSON.stringify({ ...localized.en, imageUrl }), valueVi: JSON.stringify(localized.vi), valueKo: JSON.stringify(localized.ko), updatedAt: new Date() }
      await tx.insert(siteContent).values({ key: BOOKING_CONTENT_KEY, ...values }).onConflictDoUpdate({ target: siteContent.key, set: values })
      const referenceWhere = and(eq(mediaReferences.entityType, "site_content"), eq(mediaReferences.entityId, BOOKING_CONTENT_KEY), eq(mediaReferences.fieldPath, "imageUrl"))
      if (reference) {
        await tx.insert(mediaReferences).values({ ...reference, entityType: "site_content", entityId: BOOKING_CONTENT_KEY, fieldPath: "imageUrl" }).onConflictDoUpdate({ target: [mediaReferences.entityType, mediaReferences.entityId, mediaReferences.fieldPath], set: { ...reference } })
      } else {
        await tx.delete(mediaReferences).where(referenceWhere)
      }
    })
  } catch {
    return { error: "Could not save the booking page. Check that the selected image is available and try again." }
  }
  for (const path of ["/booking", "/en/booking", "/vi/booking", "/ko/booking", "/admin/booking-content", "/admin/media"]) revalidatePath(path)
  return { success: true }
}
