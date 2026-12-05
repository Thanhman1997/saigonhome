import { AdminBookingCalendar } from "@/components/admin/booking-calendar"
import { getAdminBookingCalendarData } from "@/lib/admin-data"
import { getAdminBookingMonthFromSelection, getAdminBookingMonthRange, getAdminBookingCalendarSelection, isValidAdminBookingMonth } from "@/lib/admin-booking-calendar"

export const metadata = { title: "Lịch booking theo tháng | Admin" }

const vietnamDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

export default async function AdminBookingCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const today = vietnamDateFormatter.format(new Date())
  const params = await searchParams
  const requestedMonth = getAdminBookingMonthFromSelection(
    firstValue(params.calendarMonth),
    firstValue(params.calendarYear),
  ) ?? firstValue(params.month)
  const month = isValidAdminBookingMonth(requestedMonth) ? requestedMonth : today.slice(0, 7)
  const { startDate, endDate } = getAdminBookingMonthRange(month)
  const selectedDate = getAdminBookingCalendarSelection(month, firstValue(params.day), today)
  const dailyCounts = await getAdminBookingCalendarData(startDate, endDate)

  return <AdminBookingCalendar month={month} selectedDate={selectedDate} today={today} dailyCounts={dailyCounts} />
}
