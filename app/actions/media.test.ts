import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  assertAdmin: vi.fn(),
  transaction: vi.fn(),
  revalidatePath: vi.fn(),
  selectResults: [] as unknown[][],
  tables: {
    siteContent: { key: "site_content.key" },
    mediaAssets: { id: "media_assets.id", assetId: "media_assets.asset_id", currentVersionId: "media_assets.current_version_id", visibility: "media_assets.visibility" },
    mediaVersions: { id: "media_versions.id", assetId: "media_versions.asset_id", status: "media_versions.status", visibility: "media_versions.visibility", mimeType: "media_versions.mime_type" },
    websiteMediaUploads: { versionId: "website_media_uploads.version_id" },
    mediaReferences: { assetId: "media_references.asset_id", versionId: "media_references.version_id", entityType: "media_references.entity_type", entityId: "media_references.entity_id", fieldPath: "media_references.field_path" },
  },
}))

vi.mock("@/lib/admin-auth", () => ({ assertAdmin: mocks.assertAdmin }))
vi.mock("@/lib/db", () => ({ db: { transaction: mocks.transaction } }))
vi.mock("@/lib/db/schema", () => ({ siteContent: mocks.tables.siteContent }))
vi.mock("@/lib/db/media-storage-schema", () => ({
  mediaAssets: mocks.tables.mediaAssets,
  mediaReferences: mocks.tables.mediaReferences,
  mediaVersions: mocks.tables.mediaVersions,
  websiteMediaUploads: mocks.tables.websiteMediaUploads,
}))
vi.mock("drizzle-orm", () => ({
  and: (...conditions: unknown[]) => ({ operator: "and", conditions }),
  eq: (column: unknown, value: unknown) => ({ operator: "eq", column, value }),
  inArray: (column: unknown, values: unknown[]) => ({ operator: "inArray", column, values }),
}))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))

import { clearExperienceVideo, saveExperienceVideo } from "./media"

function configureTransaction() {
  const inserted: Record<string, unknown>[] = []
  const deleted: unknown[] = []
  const selectChain = {
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn(async () => mocks.selectResults.shift() ?? []),
  }
  const tx = {
    select: vi.fn(() => selectChain),
    insert: vi.fn(() => ({
      values: vi.fn((values: Record<string, unknown>) => {
        inserted.push(values)
        return { onConflictDoUpdate: vi.fn(async () => undefined) }
      }),
    })),
    delete: vi.fn((table: unknown) => {
      deleted.push(table)
      return { where: vi.fn(async () => undefined) }
    }),
  }
  mocks.transaction.mockImplementation(async (work: unknown) => {
    if (typeof work !== "function") throw new Error("Expected transaction callback")
    return (work as (transaction: typeof tx) => Promise<unknown>)(tx)
  })
  return { deleted, inserted }
}

const videoId = "00000000-0000-0000-0000-000000000001"
const imageId = "00000000-0000-0000-0000-000000000002"

describe("experience video database media references", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.selectResults = []
    mocks.assertAdmin.mockResolvedValue(undefined)
  })

  it("stores uploaded video and database thumbnail references with the video settings", async () => {
    mocks.selectResults = [
      [{ assetId: "video-asset", versionId: videoId }],
      [{ assetId: "image-asset", versionId: imageId }],
    ]
    const { inserted } = configureTransaction()

    await saveExperienceVideo({ videoUrl: `/api/video?id=${videoId}`, thumbnailUrl: `/api/image?id=${imageId}`, aspectRatio: 16 / 9 })

    expect(inserted).toContainEqual(expect.objectContaining({
      assetId: "video-asset",
      versionId: videoId,
      entityType: "site_content",
      entityId: "experience_video",
      fieldPath: "videoUrl",
    }))
    expect(inserted).toContainEqual(expect.objectContaining({
      assetId: "image-asset",
      versionId: imageId,
      entityType: "site_content",
      entityId: "experience_video",
      fieldPath: "thumbnailUrl",
    }))
    const settings = inserted.find((value) => value.key === "experience_video")
    expect(JSON.parse(String(settings?.valueEn))).toMatchObject({ videoUrl: `/api/video?id=${videoId}`, thumbnailUrl: `/api/image?id=${imageId}` })
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/")
  })

  it("rejects malformed database image URLs before opening a transaction", async () => {
    await expect(saveExperienceVideo({ videoUrl: "https://youtu.be/abcdefghijk", thumbnailUrl: "/api/image?id=invalid", aspectRatio: 16 / 9 })).rejects.toThrow("Choose a valid thumbnail image")
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it("removes the stored media references when the video selection is cleared", async () => {
    const { deleted } = configureTransaction()

    await clearExperienceVideo()

    expect(deleted).toEqual([mocks.tables.siteContent, mocks.tables.mediaReferences])
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/video")
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/")
  })
})
