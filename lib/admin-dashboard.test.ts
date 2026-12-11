import { describe, expect, it } from "vitest"
import { getDashboardBookingGroup, getTodayAppointmentCounts, getTodayAppointments } from "@/lib/admin-dashboard"

const today = "2026-11-29"
const now = "2026-11-29T10:00:00+07:00"

const bookings = [
  { id: 1, date: today, startAt: "2026-11-29T02:30:00.000Z", endAt: "2026-11-29T03:30:00.000Z", status: "confirmed" },
  { id: 2, date: today, startAt: "2026-11-29T02:00:00.000Z", endAt: "2026-11-29T03:00:00.000Z", status: "pending" },
  { id: 3, date: today, startAt: "2026-11-29T05:00:00.000Z", endAt: "2026-11-29T06:00:00.000Z", status: "rejected" },
  { id: 4, date: today, startAt: "2026-11-29T06:00:00.000Z", endAt: "2026-11-29T07:00:00.000Z", status: "completed" },
  { id: 5, date: today, startAt: "2026-11-29T07:00:00.000Z", endAt: "2026-11-29T08:00:00.000Z", status: "cancelled" },
  { id: 6, date: "2026-11-30", startAt: "2026-11-30T02:00:00.000Z", endAt: "2026-11-30T03:00:00.000Z", status: "confirmed" },
  { id: 7, date: today, startAt: "2026-11-29T01:00:00.000Z", endAt: "2026-11-29T02:30:00.000Z", status: "confirmed" }, 
] as const

describe("admin dashboard booking summaries", () => {
  it("shows only non-cancelled bookings on the requested local date in start-time order", () => {
    expect(getTodayAppointments(bookings, today).map(({ id }) => id)).toEqual([7, 2, 1, 3, 4])
  })

  it("counts today's booking statuses from the matching records", () => {
    expect(getTodayAppointmentCounts(bookings, today)).toEqual({
      total: 5,
      pending: 1,
      confirmed: 2,
      rejected: 1,
      completed: 1,
    })
  })

  it("separates future confirmed appointments from elapsed confirmed appointments", () => {
    expect(getDashboardBookingGroup(bookings[0], now)).toBe("confirmed")
    expect(getDashboardBookingGroup(bookings[5], now)).toBe("upcoming")
    expect(getDashboardBookingGroup(bookings[6], now)).toBe("overdue")
    expect(getDashboardBookingGroup(bookings[1], now)).toBe("pending")
    expect(getDashboardBookingGroup({ date: today, startAt: now, endAt: now, status: "cancelled" }, now)).toBe("cancelled")
  })
})
