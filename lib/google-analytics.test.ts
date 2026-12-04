import { describe, expect, it } from "vitest"
import { getAnalyticsPath, safeReferrer } from "./google-analytics"

describe("GA4 route and referrer privacy", () => {
  it("allows the existing public routes and localized service pages", () => {
    for (const path of ["/", "/booking", "/services", "/reviews", "/privacy", "/terms", "/en", "/en/services", "/vi", "/ko/booking", "/vi/services/thai-massage"]) {
      expect(getAnalyticsPath(path)).toBe(path)
    }
    expect(getAnalyticsPath("/services/")).toBe("/services")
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
