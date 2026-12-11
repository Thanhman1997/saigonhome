import { afterEach, describe, expect, it, vi } from "vitest"

const { getServicesWithDurations } = vi.hoisted(() => ({
  getServicesWithDurations: vi.fn().mockResolvedValue([{ slug: "thai" }]),
}))

vi.mock("@/lib/data", () => ({
  getServicesWithDurations,
  getServicesContent: vi.fn().mockResolvedValue(null),
}))

import robots from "./robots"
import sitemap from "./sitemap"
import { getLanguageAlternates, serializeJsonLd } from "@/lib/seo-metadata"
import nextConfig from "../next.config.mjs"

afterEach(() => vi.unstubAllEnvs())

describe("SEO routes", () => {
  it("allows crawlers to load Next.js resources", () => {
    const rules = robots().rules
    expect(Array.isArray(rules)).toBe(false)
    if (Array.isArray(rules)) throw new Error("Expected one robots rule")
    expect(rules.disallow).not.toContain("/_next/")
    expect(rules.allow).toBe("/")
  })

  it("safely serializes structured data containing HTML", () => {
    const value = { name: "</script><script>alert(1)</script>" }
    const serialized = serializeJsonLd(value)
    expect(serialized).not.toContain("<")
    expect(JSON.parse(serialized)).toEqual(value)
  })

  it.each(["production", "preview"])("uses the canonical domain for robots and all sitemap alternates in %s", async (environment) => {
    vi.stubEnv("VERCEL_ENV", environment)
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://lotus-wellness.vercel.app")
    vi.stubEnv("VERCEL_URL", "saigon-home-preview.vercel.app")

    expect(robots().sitemap).toBe("https://lotuswellness.app/sitemap.xml")
    const entries = await sitemap()
    expect(entries).toHaveLength(21)
    for (const entry of entries) {
      expect(entry.url).toMatch(/^https:\/\/lotuswellness\.app(?:\/|$)/)
      expect(entry.lastModified).toBeUndefined()
      expect(Object.values(entry.alternates?.languages ?? {})).toHaveLength(4)
      for (const alternate of Object.values(entry.alternates?.languages ?? {})) {
        expect(alternate).toMatch(/^https:\/\/lotuswellness\.app(?:\/|$)/)
      }
    }
    expect(entries.find((entry) => entry.url === "https://lotuswellness.app/vi/services/thai")?.alternates?.languages)
      .toEqual(getLanguageAlternates("/services/thai", "vi").languages)
  })

  it("deduplicates service URLs and excludes invalid service slugs", async () => {
    getServicesWithDurations.mockResolvedValueOnce([
      { slug: "thai" },
      { slug: "thai" },
      { slug: "../admin" },
      { slug: "?noindex=1" },
      { slug: "" },
      { slug: "massage-việt" },
    ])

    const entries = await sitemap()
    const urls = entries.map((entry) => entry.url)
    expect(urls).toHaveLength(24)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls).toContain("https://lotuswellness.app/vi/services/massage-vi%E1%BB%87t")
    expect(urls.every((url) => new URL(url).origin === "https://lotuswellness.app")).toBe(true)
    expect(urls.some((url) => url.includes("admin") || url.includes("?"))).toBe(false)
  })

  it("generates self-canonical and reciprocal language alternates", () => {
    for (const [locale, path] of [["en", "/services"], ["vi", "/vi/services"], ["ko", "/ko/services"]] as const) {
      const alternates = getLanguageAlternates("/services", locale)
      expect(alternates.canonical).toBe(`https://lotuswellness.app${path}`)
      expect(alternates.languages).toEqual({
        en: "https://lotuswellness.app/services",
        vi: "https://lotuswellness.app/vi/services",
        ko: "https://lotuswellness.app/ko/services",
        "x-default": "https://lotuswellness.app/services",
      })
    }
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
