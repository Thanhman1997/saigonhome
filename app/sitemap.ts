import type { MetadataRoute } from "next"
import { getServicesContent, getServicesWithDurations } from "@/lib/data"
import { getCanonicalSiteUrl } from "@/lib/site-url"
import { getLanguageUrls, SEO_CONTENT_LAST_MODIFIED } from "@/lib/seo-metadata"
import { localizePath } from "@/lib/i18n/routes"
import type { Locale } from "@/lib/i18n/dictionary"

export const dynamic = "force-dynamic"

const locales: Locale[] = ["en", "vi", "ko"]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getCanonicalSiteUrl()
  const [services, servicesContent] = await Promise.all([getServicesWithDurations(), getServicesContent()])
  const serviceLastModified = servicesContent?.updatedAt ?? SEO_CONTENT_LAST_MODIFIED
  const servicePaths = services
    .filter((service) => /^[\p{L}\p{N}][\p{L}\p{N}._~-]*$/u.test(service.slug))
    .map((service) => `/services/${encodeURIComponent(service.slug)}`)
  const paths = [...new Set(["/", "/booking", "/services", ...servicePaths, "/reviews", "/privacy", "/terms"])]

  return paths.flatMap((path) => {
    const lastModified = path === "/services" ? serviceLastModified : SEO_CONTENT_LAST_MODIFIED
    const alternates = getLanguageUrls(path, siteUrl)
    return locales.map((locale) => ({
      url: `${siteUrl}${localizePath(path, locale)}`,
      lastModified,
      changeFrequency: path === "/" ? "weekly" : path.startsWith("/services") ? "weekly" : "monthly",
      priority: path === "/" ? 1 : path.startsWith("/services") ? 0.8 : 0.6,
      alternates: { languages: alternates },
    }))
  })
}
