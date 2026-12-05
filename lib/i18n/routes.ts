import type { Locale } from "@/lib/i18n/dictionary"

const localeCodes = new Set<Locale>(["en", "vi", "ko"])
const privateRoutePrefixes = ["/admin", "/affiliate", "/api", "/booking/manage", "/booking-review"]

export function isLocale(value: string): value is Locale {
  return localeCodes.has(value as Locale)
}

function splitSuffix(value: string) {
  const suffixIndex = value.search(/[?#]/)
  return suffixIndex < 0
    ? { pathname: value, suffix: "" }
    : { pathname: value.slice(0, suffixIndex), suffix: value.slice(suffixIndex) }
}

export function stripLocalePrefix(value: string) {
  const { pathname, suffix } = splitSuffix(value)
  const match = pathname.match(/^\/(?:vi|ko)(?=\/|$)/)
  if (!match) return `${pathname || "/"}${suffix}`
  const unlocalizedPath = pathname.slice(match[0].length) || "/"
  return `${unlocalizedPath.startsWith("/") ? unlocalizedPath : `/${unlocalizedPath}`}${suffix}`
}

function isPrivatePath(pathname: string) {
  return privateRoutePrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

export function localizePath(value: string, locale: Locale) {
  if (!value.startsWith("/") || value.startsWith("//")) return value

  const { pathname: rawPathname, suffix } = splitSuffix(value)
  const normalizedPath = stripLocalePrefix(rawPathname)
  if (isPrivatePath(normalizedPath)) return `${normalizedPath}${suffix}`
  if (locale === "en") return `${normalizedPath}${suffix}`
  return `/${locale}${normalizedPath === "/" ? "" : normalizedPath}${suffix}`
}

export function isLocalizedHomePath(pathname: string) {
  return stripLocalePrefix(pathname) === "/"
}
