import { afterEach, describe, expect, it, vi } from "vitest"
import { uploadMedia } from "./upload-media"
import { WEBSITE_VIDEO_LIMIT } from "./website-video"

function video(size: number) {
  return { size, type: "video/mp4", name: "video.mp4", arrayBuffer: async () => new ArrayBuffer(0) } as File
}

afterEach(() => vi.unstubAllGlobals())

describe("client video upload limits", () => {
  it.each([100 * 1024 * 1024, 150 * 1024 * 1024])("starts an upload for a %i byte video", async (size) => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "test upload stopped" }) })
    vi.stubGlobal("fetch", fetchMock)
    await expect(uploadMedia(video(size))).rejects.toThrow("test upload stopped")
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it("rejects videos over 150 MB before uploading", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    await expect(uploadMedia(video(WEBSITE_VIDEO_LIMIT + 1))).rejects.toThrow("150 MB")
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
