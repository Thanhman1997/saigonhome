import { describe, expect, it } from "vitest"
import { getAdminBookingMonthFromSelection, getAdminBookingMonthRange, getAdminBookingCalendarSelection, isValidAdminBookingMonth } from "@/lib/admin-booking-calendar"

describe("admin booking calendar date handling", () => {
  it("accepts a valid month and rejects malformed or out-of-range months", () => {
    expect(isValidAdminBookingMonth("2026-11")).toBe(true)
    expect(isValidAdminBookingMonth("2026-13")).toBe(false)
    expect(isValidAdminBookingMonth("26-11")).toBe(false)
    expect(isValidAdminBookingMonth("1899-12")).toBe(false)
  })

  it("combines the selected year and month into a valid calendar month", () => {
    expect(getAdminBookingMonthFromSelection("11", "2026")).toBe("2026-11")
    expect(getAdminBookingMonthFromSelection("2", "2024")).toBe("2024-02")
    expect(getAdminBookingMonthFromSelection("13", "2026")).toBeUndefined()
    expect(getAdminBookingMonthFromSelection("11", "1899")).toBeUndefined()
    expect(getAdminBookingMonthFromSelection(undefined, "2026")).toBeUndefined()
  })

  it("returns inclusive bounds for the requested month, including leap years", () => {
    expect(getAdminBookingMonthRange("2024-02")).toEqual({
      startDate: "2024-02-01",
      endDate: "2024-02-29",
      daysInMonth: 29,
    })
  })

  it("keeps the selected day inside the month and falls back to today or its first day", () => {
    expect(getAdminBookingCalendarSelection("2026-11", "2026-11-29", "2026-11-01")).toBe("2026-11-29")
    expect(getAdminBookingCalendarSelection("2026-11", "2026-12-01", "2026-11-29")).toBe("2026-11-29")
    expect(getAdminBookingCalendarSelection("2026-11", "2026-11-31", "2026-11-29")).toBe("2026-11-29")
    expect(getAdminBookingCalendarSelection("2026-10", undefined, "2026-11-29")).toBe("2026-10-01")
  })
})
