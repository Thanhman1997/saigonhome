import { afterEach, describe, expect, it, vi } from "vitest"
import { GA_MEASUREMENT_ID, getAnalyticsPath, safeReferrer, trackBookingEvent } from "./google-analytics"

describe("GA4 route and referrer privacy", () => {
  it("allows the existing public routes and localized service pages", () => {
    for (const path of ["/", "/booking", "/services", "/reviews", "/privacy", "/terms", "/en", "/en/services", "/vi", "/ko/booking", "/vi/services/thai-massage"]) {
      expect(getAnalyticsPath(path)).toBe(path)
    }
    expect(getAnalyticsPath("/services/")).toBe("/services")
    for (const locale of ["en", "vi", "ko"]) {
      for (const suffix of ["", "/booking", "/services", "/reviews", "/privacy", "/terms", "/services/thai-1", "/services/4-hands", "/services/massage-90-minutes"]) {
        const path = `/${locale}${suffix}`
        expect(getAnalyticsPath(path)).toBe(path)
      }
    }
    expect(getAnalyticsPath("/services/thai-1")).toBe("/services/thai-1")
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

describe("GA4 booking events", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("sends only fixed metadata on public pages, without query or form fields", () => {
    const gtag = vi.fn()
    vi.stubGlobal("window", {
      location: { pathname: "/vi/services/thai-1", origin: "https://example.com", search: "?email=private@example.com" },
      gtag,
    })

    trackBookingEvent("booking_click")
    trackBookingEvent("booking_submitted")

    for (const [command, event, parameters] of gtag.mock.calls) {
      expect(command).toBe("event")
      expect(["booking_click", "booking_submitted"]).toContain(event)
      expect(parameters).toEqual({ send_to: GA_MEASUREMENT_ID, page_location: "https://example.com/vi/services/thai-1", page_title: "Lotus Wellness" })
    }
    expect(gtag).toHaveBeenCalledTimes(2)
  })

  it("does not send events from private pages or while GA is disabled", () => {
    const gtag = vi.fn()
    vi.stubGlobal("window", { location: { pathname: "/booking/manage", origin: "https://example.com" }, gtag })
    trackBookingEvent("booking_click")
    vi.stubGlobal("window", { location: { pathname: "/booking", origin: "https://example.com" }, gtag, "ga-disable-G-QF78H6C001": true })
    trackBookingEvent("booking_submitted")
    expect(gtag).not.toHaveBeenCalled()
  })
})
