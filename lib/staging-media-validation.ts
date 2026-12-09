import { createHash } from "node:crypto"
import sharp from "sharp"
import { detectMediaKind } from "./media-signature"

export const STAGING_IMAGE_LIMIT = 8 * 1024 * 1024
export const STAGING_CHUNK_LIMIT = 1024 * 1024
const MAX_IMAGE_PIXELS = 20_000_000

const imageFormats = {
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
} as const

type ImageFormat = keyof typeof imageFormats
export type StagingChunk = { index: number; data: Buffer }

export function assembleStagingImage(chunks: StagingChunk[], expectedSize: number, expectedSha256: string, limit = STAGING_IMAGE_LIMIT): Buffer {
  if (!Number.isSafeInteger(expectedSize) || expectedSize < 1 || expectedSize > limit || !/^[a-f0-9]{64}$/.test(expectedSha256)) {
    throw new Error("Invalid image size or checksum")
  }
  const expectedChunks = Math.ceil(expectedSize / STAGING_CHUNK_LIMIT)
  if (chunks.length !== expectedChunks) throw new Error("Missing or extra chunks")

  const hash = createHash("sha256")
  for (let index = 0; index < chunks.length; index++) {
    const chunk = chunks[index]
    const size = index === chunks.length - 1 ? expectedSize - index * STAGING_CHUNK_LIMIT : STAGING_CHUNK_LIMIT
    if (chunk.index !== index || chunk.data.length !== size) throw new Error("Invalid chunk sequence or size")
    hash.update(chunk.data)
  }
  if (hash.digest("hex") !== expectedSha256) throw new Error("Image checksum mismatch")
  return Buffer.concat(chunks.map((chunk) => chunk.data), expectedSize)
}

export async function validateStagingImage(bytes: Buffer, declaredMime: string) {
  if (bytes.length < 1 || bytes.length > STAGING_IMAGE_LIMIT) throw new Error("Invalid image size")
  const kind = detectMediaKind(bytes)
  if (!kind || !(kind in imageFormats) || imageFormats[kind as ImageFormat] !== declaredMime) {
    throw new Error("Image type does not match its content")
  }
  const image = sharp(bytes, { failOn: "error", limitInputPixels: MAX_IMAGE_PIXELS, animated: true })
  const metadata = await image.metadata()
  if (metadata.format !== kind || !metadata.width || !metadata.height || (metadata.pages ?? 1) !== 1 || metadata.width * metadata.height > MAX_IMAGE_PIXELS) {
    throw new Error("Unsupported image dimensions or animation")
  }
  await image.stats()
  return {
    mimeType: declaredMime,
    byteSize: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    width: metadata.width,
    height: metadata.height,
  }
}
