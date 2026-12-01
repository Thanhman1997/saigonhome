import { describe, expect, it } from "vitest"
import { isLocalizedHomePath, localizePath, stripLocalePrefix } from "@/lib/i18n/routes"
import { getLanguageAlternates } from "@/lib/seo-metadata"

describe("localized routes", () => {
  it("keeps English routes unchanged and prefixes Vietnamese and Korean paths", () => {
    expect(localizePath("/services/thai", "en")).toBe("/services/thai")
    expect(localizePath("/services/thai", "vi")).toBe("/vi/services/thai")
    expect(localizePath("/services/thai", "ko")).toBe("/ko/services/thai")
  })

  it("preserves query strings and fragments while switching locale", () => {
    expect(localizePath("/vi/reviews?invite=token#form", "ko")).toBe("/ko/reviews?invite=token#form")
  })

  it("keeps private workflow routes unlocalized", () => {
    expect(localizePath("/booking/manage?lang=vi", "ko")).toBe("/booking/manage?lang=vi")
    expect(localizePath("/affiliate/login", "vi")).toBe("/affiliate/login")
  })

  it("normalizes localized home routes", () => {
    expect(stripLocalePrefix("/vi")).toBe("/")
    expect(stripLocalePrefix("/ko/services?x=1")).toBe("/services?x=1")
    expect(isLocalizedHomePath("/vi")).toBe(true)
    expect(isLocalizedHomePath("/ko/services")).toBe(false)
  })

  it("creates reciprocal locale alternates with English x-default", () => {
    const alternates = getLanguageAlternates("/services", "vi")
    expect(new URL(String(alternates.canonical)).pathname).toBe("/vi/services")
    const languagePaths = Object.fromEntries(Object.entries(alternates.languages ?? {}).map(([locale, url]) => [locale, new URL(String(url)).pathname]))
    expect(languagePaths).toEqual({ en: "/services", vi: "/vi/services", ko: "/ko/services", "x-default": "/services" })
  })
})
