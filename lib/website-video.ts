export const WEBSITE_VIDEO_LIMIT = 150 * 1024 * 1024

export function getWebsiteVideoId(value: unknown): string | null {
  if (typeof value !== "string") return null
  const match = /^\/api\/video\?id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(value)
  return match?.[1] ?? null
}
