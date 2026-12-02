import type { MetadataRoute } from "next"
import { getCanonicalSiteUrl } from "@/lib/site-url"

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getCanonicalSiteUrl()
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/", "/payment/", "/api/", "/_next/", "/.well-known/"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
