import mediaInfoFactory from "mediainfo.js"
import { detectMediaKind } from "./media-signature"

export const STAGING_VIDEO_LIMIT = 8 * 1024 * 1024
const MAX_VIDEO_PIXELS = 4096 * 2160
const MAX_DURATION_SECONDS = 300

export async function probeStagingVideo(bytes: Buffer, declaredMime: string, limit = STAGING_VIDEO_LIMIT) {
  if (bytes.length < 1 || bytes.length > limit) throw new Error("Invalid video size")
  const kind = detectMediaKind(bytes)
  if (!((kind === "mp4" && declaredMime === "video/mp4") || (kind === "webm" && declaredMime === "video/webm"))) {
    throw new Error("Video type does not match its content")
  }

  const mediaInfo = await mediaInfoFactory({ format: "object" })
  try {
    const result = await mediaInfo.analyzeData(bytes.length, (size, offset) => bytes.subarray(offset, offset + size))
    const tracks = result.media?.track ?? []
    const general = tracks.find((track) => track["@type"] === "General")
    const video = tracks.find((track) => track["@type"] === "Video")
    const expectedFormat = kind === "mp4" ? "MPEG-4" : "WebM"
    const width = video?.Width
    const height = video?.Height
    const duration = general?.Duration ?? video?.Duration
    if (general?.Format !== expectedFormat || !video || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || !width || !height || width < 1 || height < 1 || width * height > MAX_VIDEO_PIXELS || !duration || !Number.isFinite(duration) || duration <= 0 || duration > MAX_DURATION_SECONDS) {
      throw new Error("Unsupported or incomplete video metadata")
    }
    return { mimeType: declaredMime, width, height, durationMs: Math.round(duration * 1000) }
  } finally {
    mediaInfo.close()
  }
}
