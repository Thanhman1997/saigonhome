import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { GA_MEASUREMENT_ID, getAnalyticsPath, safeReferrer } from "./google-analytics"

describe("GA4 route and referrer privacy", () => {
  it("allows public and localized pages, but redacts service slugs", () => {
    for (const path of ["/", "/booking", "/services", "/reviews", "/privacy", "/terms", "/en", "/en/services", "/vi", "/ko/booking"]) {
      expect(getAnalyticsPath(path)).toBe(path)
    }
    expect(getAnalyticsPath("/services/")).toBe("/services")
    for (const locale of ["en", "vi", "ko"]) {
      for (const suffix of ["", "/booking", "/services", "/reviews", "/privacy", "/terms"]) {
        expect(getAnalyticsPath(`/${locale}${suffix}`)).toBe(`/${locale}${suffix}`)
      }
      for (const slug of ["thai-1", "4-hands", "massage-90-minutes", "customer-name"]) {
        expect(getAnalyticsPath(`/${locale}/services/${slug}`)).toBe(`/${locale}/services/[service]`)
      }
    }
  })

  it("excludes private, unknown and potentially sensitive paths", () => {
    for (const path of ["/admin", "/affiliate/dashboard", "/booking/manage", "/booking-review/123", "/vi/booking/manage", "/services/user@example.com", "/services/123456789", "/new-route"]) {
      expect(getAnalyticsPath(path)).toBeNull()
    }
  })

  it("only retains a referrer's origin", () => {
    expect(safeReferrer("https://example.com/private?email=someone@example.com#token")).toBe("https://example.com/")
    expect(safeReferrer("javascript:alert(1)")).toBe("")
    expect(safeReferrer("")).toBe("")
  })
})

describe("GA4 booking events and consent", () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

  it("sends only fixed metadata after consent and verified GA4 configuration", async () => {
    vi.stubEnv("NEXT_PUBLIC_GA4_SAFE_CONFIG_CONFIRMED", "true")
    const { trackBookingEvent } = await import("./google-analytics")
    const gtag = vi.fn()
    vi.stubGlobal("document", { cookie: "lotus-analytics-consent=accepted" })
    vi.stubGlobal("window", { location: { pathname: "/vi/services/thai-1", origin: "https://example.com", search: "?email=private@example.com" }, gtag })
    trackBookingEvent("booking_click")
    trackBookingEvent("booking_submitted")
    expect(gtag).toHaveBeenCalledTimes(2)
    for (const [command, event, parameters] of gtag.mock.calls) {
      expect(command).toBe("event")
      expect(["booking_click", "booking_submitted"]).toContain(event)
      expect(parameters).toEqual({ send_to: GA_MEASUREMENT_ID, page_location: "https://example.com/vi/services/[service]", page_title: "Lotus Wellness" })
    }
  })

  it("does not send events without consent, on private pages, or while GA is disabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_GA4_SAFE_CONFIG_CONFIRMED", "true")
    const { trackBookingEvent } = await import("./google-analytics")
    const gtag = vi.fn()
    vi.stubGlobal("document", { cookie: "lotus-analytics-consent=rejected" })
    vi.stubGlobal("window", { location: { pathname: "/booking", origin: "https://example.com" }, gtag })
    trackBookingEvent("booking_submitted")
    vi.stubGlobal("document", { cookie: "lotus-analytics-consent=accepted" })
    vi.stubGlobal("window", { location: { pathname: "/booking/manage", origin: "https://example.com" }, gtag })
    trackBookingEvent("booking_click")
    vi.stubGlobal("window", { location: { pathname: "/booking", origin: "https://example.com" }, gtag, "ga-disable-G-QF78H6C001": true })
    trackBookingEvent("booking_submitted")
    expect(gtag).not.toHaveBeenCalled()
  })

  it("fails closed until the GA4 stream configuration is confirmed", async () => {
    vi.stubEnv("NEXT_PUBLIC_GA4_SAFE_CONFIG_CONFIRMED", "false")
    const { trackBookingEvent } = await import("./google-analytics")
    const gtag = vi.fn()
    vi.stubGlobal("document", { cookie: "lotus-analytics-consent=accepted" })
    vi.stubGlobal("window", { location: { pathname: "/booking", origin: "https://example.com" }, gtag })
    trackBookingEvent("booking_submitted")
    expect(gtag).not.toHaveBeenCalled()
  })
})
