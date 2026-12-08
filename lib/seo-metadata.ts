import type { Metadata } from "next"
import type { Locale } from "@/lib/i18n/dictionary"
import { localizePath, stripLocalePrefix } from "@/lib/i18n/routes"
import { getCanonicalSiteUrl } from "@/lib/site-url"

export const SEO_CONTENT_LAST_MODIFIED = new Date("2026-12-01T00:00:00.000Z")

export function serializeJsonLd(value: object): string {
  return JSON.stringify(value).replace(/</g, "\\u003c")
}

export const openGraphLocales: Record<Locale, string> = {
  en: "en_US",
  vi: "vi_VN",
  ko: "ko_KR",
}

export function localizedUrl(path: string, locale: Locale, origin = getCanonicalSiteUrl()) {
  return `${origin}${localizePath(stripLocalePrefix(path), locale)}`
}

export function getLanguageAlternates(path: string, locale: Locale = "en"): NonNullable<Metadata["alternates"]> {
  return {
    canonical: localizedUrl(path, locale),
    languages: {
      en: localizedUrl(path, "en"),
      vi: localizedUrl(path, "vi"),
      ko: localizedUrl(path, "ko"),
      "x-default": localizedUrl(path, "en"),
    },
  }
}

export function getLanguageUrls(path: string, origin: string) {
  return {
    en: localizedUrl(path, "en", origin),
    vi: localizedUrl(path, "vi", origin),
    ko: localizedUrl(path, "ko", origin),
    "x-default": localizedUrl(path, "en", origin),
  }
}
