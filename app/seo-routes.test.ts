import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/data", () => ({
  getServicesWithDurations: vi.fn().mockResolvedValue([{ slug: "thai" }]),
  getServicesContent: vi.fn().mockResolvedValue(null),
}))

import robots from "./robots"
import sitemap from "./sitemap"
import { getLanguageAlternates } from "@/lib/seo-metadata"
import nextConfig from "../next.config.mjs"

afterEach(() => vi.unstubAllEnvs())

describe("SEO routes", () => {
  it.each(["production", "preview"])("uses the canonical domain for robots and all sitemap alternates in %s", async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment)
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://lotus-wellness.vercel.app")
    vi.stubEnv("VERCEL_URL", "saigon-home-preview.vercel.app")

    expect(robots().sitemap).toBe("https://lotuswellness.app/sitemap.xml")
    const entries = await sitemap()
    expect(entries).toHaveLength(21)
    for (const entry of entries) {
      expect(entry.url).toMatch(/^https:\/\/lotuswellness\.app(?:\/|$)/)
      expect(Object.values(entry.alternates?.languages ?? {})).toHaveLength(4)
      for (const alternate of Object.values(entry.alternates?.languages ?? {})) {
        expect(alternate).toMatch(/^https:\/\/lotuswellness\.app(?:\/|$)/)
      }
    }
    expect(entries.find((entry) => entry.url === "https://lotuswellness.app/vi/services/thai")?.alternates?.languages)
      .toEqual(getLanguageAlternates("/services/thai", "vi").languages)
  })

  it("keeps preview responses noindex", async () => {
    vi.stubEnv("VERCEL_ENV", "preview")
    const headers = await nextConfig.headers!()
    expect(headers[0].headers).toContainEqual({ key: "X-Robots-Tag", value: "noindex, nofollow" })
  })

  it("does not add the preview noindex header in production", async () => {
    vi.stubEnv("VERCEL_ENV", "production")
    const headers = await nextConfig.headers!()
    expect(headers[0].headers.some((header) => header.key === "X-Robots-Tag")).toBe(false)
  })
})
