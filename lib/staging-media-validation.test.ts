import { createHash } from "node:crypto"
import sharp from "sharp"
import { describe, expect, it } from "vitest"
import { assembleStagingImage, STAGING_CHUNK_LIMIT, STAGING_IMAGE_LIMIT, validateStagingImage } from "./staging-media-validation"

const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")

describe("staging media validation", () => {
  it("assembles ordered chunks only when size and checksum match", () => {
    const bytes = Buffer.alloc(STAGING_CHUNK_LIMIT + 7, 42)
    const chunks = [{ index: 0, data: bytes.subarray(0, STAGING_CHUNK_LIMIT) }, { index: 1, data: bytes.subarray(STAGING_CHUNK_LIMIT) }]
    expect(assembleStagingImage(chunks, bytes.length, hash(bytes))).toEqual(bytes)
    expect(() => assembleStagingImage(chunks.toReversed(), bytes.length, hash(bytes))).toThrow()
    expect(() => assembleStagingImage(chunks.slice(0, 1), bytes.length, hash(bytes))).toThrow()
    expect(() => assembleStagingImage(chunks, bytes.length, "0".repeat(64))).toThrow()
    expect(() => assembleStagingImage(chunks, STAGING_IMAGE_LIMIT + 1, hash(bytes))).toThrow()
  })

  it("decodes a real image and verifies its declared format", async () => {
    const image = await sharp({ create: { width: 2, height: 3, channels: 3, background: "#123456" } }).png().toBuffer()
    await expect(validateStagingImage(image, "image/png")).resolves.toMatchObject({ width: 2, height: 3, byteSize: image.length, sha256: hash(image) })
    await expect(validateStagingImage(image, "image/jpeg")).rejects.toThrow()
    await expect(validateStagingImage(image.subarray(0, 16), "image/png")).rejects.toThrow()
    await expect(validateStagingImage(Buffer.from("<svg></svg>"), "image/svg+xml")).rejects.toThrow()
  })
})
