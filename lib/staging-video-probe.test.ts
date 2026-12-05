import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { probeStagingVideo, STAGING_VIDEO_LIMIT } from "./staging-video-probe"

// CC0 media samples from MDN's interactive examples.
const sample = (extension: string) => readFileSync(join(process.cwd(), "lib", `staging-video-test.${extension}`))

describe("staging video metadata probe", () => {
  it.each([["mp4", "video/mp4"], ["webm", "video/webm"]])("recognizes a real %s video", async (extension, mime) => {
    await expect(probeStagingVideo(sample(extension), mime)).resolves.toMatchObject({ mimeType: mime, width: 960, height: 540, durationMs: expect.any(Number) })
  })

  it("rejects mismatched, truncated and oversized input", async () => {
    const video = sample("webm")
    await expect(probeStagingVideo(video, "video/mp4")).rejects.toThrow()
    await expect(probeStagingVideo(video.subarray(0, 16), "video/webm")).rejects.toThrow()
    await expect(probeStagingVideo(Buffer.alloc(STAGING_VIDEO_LIMIT + 1), "video/mp4")).rejects.toThrow()
  })
})
