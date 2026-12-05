export type DashboardBookingGroup = "pending" | "confirmed" | "upcoming" | "overdue" | "rejected" | "completed" | "cancelled"

type ScheduledBooking = {
  date: string
  startAt: Date | string
  endAt: Date | string
  status: string
}

export function getTodayAppointments<T extends ScheduledBooking>(bookings: readonly T[], today: string): T[] {
  return bookings
    .filter((booking) => booking.date === today && booking.status !== "cancelled")
    .slice()
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
}

export function getTodayAppointmentCounts(bookings: readonly ScheduledBooking[], today: string) {
  const appointments = getTodayAppointments(bookings, today)
  return {
    total: appointments.length,
    pending: appointments.filter((booking) => booking.status === "pending").length,
    confirmed: appointments.filter((booking) => booking.status === "confirmed").length,
    rejected: appointments.filter((booking) => booking.status === "rejected").length,
    completed: appointments.filter((booking) => booking.status === "completed").length,
  }
}

export function getDashboardBookingGroup(booking: ScheduledBooking, now: Date | string): DashboardBookingGroup | null {
  if (booking.status === "confirmed") {
    const currentTime = new Date(now).getTime()
    if (new Date(booking.startAt).getTime() > currentTime) return "upcoming"
    if (new Date(booking.endAt).getTime() <= currentTime) return "overdue"
    return "confirmed"
  }

  if (["pending", "rejected", "completed", "cancelled"].includes(booking.status)) {
    return booking.status as DashboardBookingGroup
  }

  return null
}
