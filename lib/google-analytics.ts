export const GA_MEASUREMENT_ID = "G-QF78H6C001"

const publicPages = new Set(["/", "/booking", "/services", "/reviews", "/privacy", "/terms"])

export function getAnalyticsPath(pathname: string): string | null {
  const path = pathname.replace(/\/$/, "") || "/"
  const unlocalized = path.replace(/^\/(?:en|vi|ko)(?=\/|$)/, "") || "/"
  if (publicPages.has(unlocalized)) return path
  const serviceSlug = /^\/services\/([a-z0-9][a-z0-9-]{0,79})$/.exec(unlocalized)?.[1]
  if (serviceSlug && !/\d{7}/.test(serviceSlug)) return path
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

type AnalyticsCommand = (...args: unknown[]) => void

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: AnalyticsCommand
    "ga-disable-G-QF78H6C001"?: boolean
  }
}

export function trackBookingEvent(name: "booking_click" | "booking_submitted") {
  if (typeof window === "undefined" || !getAnalyticsPath(window.location.pathname) || window["ga-disable-G-QF78H6C001"]) return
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
