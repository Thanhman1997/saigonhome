export const GA_MEASUREMENT_ID = "G-QF78H6C001"
export const ANALYTICS_CONSENT_COOKIE = "lotus-analytics-consent"
export const GA4_CONFIG_VERIFIED = process.env.NEXT_PUBLIC_GA4_SAFE_CONFIG_CONFIRMED === "true"

const publicPages = new Set(["/", "/booking", "/services", "/reviews", "/privacy", "/terms"])

export function getAnalyticsPath(pathname: string): string | null {
  const path = pathname.replace(/\/$/, "") || "/"
  const unlocalized = path.replace(/^\/(?:en|vi|ko)(?=\/|$)/, "") || "/"
  if (publicPages.has(unlocalized)) return path
  const serviceSlug = /^\/services\/([a-z0-9][a-z0-9-]{0,79})$/.exec(unlocalized)?.[1]
  if (serviceSlug && !/\d{7}/.test(serviceSlug)) return path.replace(/\/services\/[^/]+$/, "/services/[service]")
  return null
}

export function safeReferrer(referrer: string): string {
  try {
    const url = new URL(referrer)
    return url.protocol === "http:" || url.protocol === "https:" ? `${url.origin}/` : ""
  } catch {
    return ""
  }
}

export type AnalyticsConsent = "accepted" | "rejected" | null

export function readAnalyticsConsent(): AnalyticsConsent {
  if (typeof document === "undefined") return null
  const value = document.cookie.split("; ").find((part) => part.startsWith(`${ANALYTICS_CONSENT_COOKIE}=`))?.split("=")[1]
  return value === "accepted" || value === "rejected" ? value : null
}

export function saveAnalyticsConsent(value: Exclude<AnalyticsConsent, null>) {
  if (value === "rejected") {
    window["ga-disable-G-QF78H6C001"] = true
    window.gtag?.("consent", "update", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" })
    const hostname = window.location.hostname
    const labels = hostname.split(".")
    const domains = ["", ...labels.slice(0, -1).map((_, index) => `; Domain=${labels.slice(index).join(".")}`)]
    for (const cookie of document.cookie.split("; ")) {
      const name = cookie.split("=")[0]
      if (/^_ga(?:_|$)/.test(name)) {
        for (const domain of domains) document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${domain}`
      }
    }
  }
  document.cookie = `${ANALYTICS_CONSENT_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`
  window.dispatchEvent(new Event("lotus-analytics-consent"))
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel("lotus-analytics-consent")
    channel.postMessage(value)
    channel.close()
  }
}

type AnalyticsCommand = (...args: unknown[]) => void

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: AnalyticsCommand
    "ga-disable-G-QF78H6C001"?: boolean
  }
}

export function trackBookingEvent(name: "booking_click" | "booking_submitted") {
  if (typeof window === "undefined" || !GA4_CONFIG_VERIFIED || readAnalyticsConsent() !== "accepted" || !getAnalyticsPath(window.location.pathname) || window["ga-disable-G-QF78H6C001"]) return
  try {
    window.gtag?.("event", name, {
      send_to: GA_MEASUREMENT_ID,
      page_location: `${window.location.origin}${getAnalyticsPath(window.location.pathname)}`,
      page_title: "Lotus Wellness",
    })
  } catch {
    // Analytics must never interrupt booking.
  }
}
