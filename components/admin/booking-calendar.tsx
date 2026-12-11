import Link from "next/link"
import { eachDayOfInterval, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from "date-fns"
import { vi } from "date-fns/locale"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { cn } from "@/lib/utils"

type DailyBookingCount = { date: string; total: number }

type AdminBookingCalendarProps = {
  month: string
  selectedDate: string
  today: string
  dailyCounts: DailyBookingCount[]
}

const weekdays = [
  { short: "T2", full: "Thứ Hai" },
  { short: "T3", full: "Thứ Ba" },
  { short: "T4", full: "Thứ Tư" },
  { short: "T5", full: "Thứ Năm" },
  { short: "T6", full: "Thứ Sáu" },
  { short: "T7", full: "Thứ Bảy" },
  { short: "CN", full: "Chủ nhật" },
]

const calendarMonths = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label: `Tháng ${index + 1}`,
}))

const calendarSelectClassName = "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs outline-none transition focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"

function monthHref(month: string) {
  return `/admin/booking-calendar?month=${month}`
}

export function AdminBookingCalendar({ month, selectedDate, today, dailyCounts }: AdminBookingCalendarProps) {
  const monthStart = startOfMonth(parseISO(`${month}-01`))
  const monthEnd = endOfMonth(monthStart)
  const calendarDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 1 }),
  })
  const monthLabel = format(monthStart, "LLLL yyyy", { locale: vi })
  const selectedMonth = month.slice(5, 7)
  const selectedYear = Number(month.slice(0, 4))
  const currentYear = Number(today.slice(0, 4))
  const calendarYears = [...new Set([...Array.from({ length: 21 }, (_, index) => currentYear - 10 + index), selectedYear])].sort((first, second) => first - second)
  const countsByDate = new Map(dailyCounts.map(({ date, total }) => [date, total]))
  const totalBookings = dailyCounts.reduce((total, entry) => total + entry.total, 0)
  const daysWithBookings = dailyCounts.filter((entry) => entry.total > 0).length
  const busiestDay = dailyCounts.reduce<DailyBookingCount | null>((busiest, entry) => {
    if (!busiest || entry.total > busiest.total) return entry
    return busiest
  }, null)
  const selectedBookings = countsByDate.get(selectedDate) ?? 0
  const selectedDateLabel = format(parseISO(`${selectedDate}T12:00:00`), "EEEE, d MMMM yyyy", { locale: vi })

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-primary">Đặt lịch</p>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Lịch booking</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">Xem nhanh số lượng booking đã có theo từng ngày trong tháng.</p>
      </header>

      <section aria-label="Tổng quan booking tháng" className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Tổng booking trong tháng</CardTitle></CardHeader>
          <CardContent><p className="font-mono text-3xl font-semibold tabular-nums text-foreground">{totalBookings}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Ngày có booking</CardTitle></CardHeader>
          <CardContent><p className="font-mono text-3xl font-semibold tabular-nums text-foreground">{daysWithBookings}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Nhiều booking nhất trong ngày</CardTitle></CardHeader>
          <CardContent>
            <p className="font-mono text-3xl font-semibold tabular-nums text-foreground">{busiestDay?.total ?? 0}</p>
            {busiestDay && <p className="mt-1 text-sm text-muted-foreground">Ngày {Number(busiestDay.date.slice(-2))}</p>}
          </CardContent>
        </Card>
      </section>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-5 border-b border-border bg-card/70 p-4 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Lịch theo tháng</p>
            <CardTitle className="text-3xl font-semibold capitalize tracking-tight text-foreground sm:text-4xl">{monthLabel}</CardTitle>
            <p className="text-sm leading-relaxed text-muted-foreground">Số booking trong tháng, ngoại trừ lịch đã hủy.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end lg:justify-end">
            <form action="/admin/booking-calendar" method="get" className="flex flex-col gap-3 rounded-xl border border-border bg-background/70 p-3 shadow-sm sm:flex-row sm:items-end">
              <FieldGroup className="grid flex-1 grid-cols-2 gap-3">
                <Field className="min-w-0 gap-1.5">
                  <FieldLabel htmlFor="booking-calendar-month" className="text-xs font-medium text-muted-foreground">Tháng</FieldLabel>
                  <select id="booking-calendar-month" name="calendarMonth" required defaultValue={selectedMonth} className={calendarSelectClassName}>
                    {calendarMonths.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </Field>
                <Field className="min-w-0 gap-1.5">
                  <FieldLabel htmlFor="booking-calendar-year" className="text-xs font-medium text-muted-foreground">Năm</FieldLabel>
                  <select id="booking-calendar-year" name="calendarYear" required defaultValue={String(selectedYear)} className={calendarSelectClassName}>
                    {calendarYears.map((year) => <option key={year} value={year}>{year}</option>)}
                  </select>
                </Field>
              </FieldGroup>
              <Button type="submit" className="h-10 shrink-0 rounded-lg px-4 sm:w-auto">Xem tháng</Button>
            </form>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 p-3 sm:gap-4 sm:p-5">
          <div aria-hidden="true" className="grid grid-cols-7 gap-1 sm:gap-2">
            {weekdays.map((weekday) => <span key={weekday.short} title={weekday.full} className="py-2 text-center text-sm font-medium text-muted-foreground">{weekday.short}</span>)}
          </div>
          <ol aria-label={`Ngày trong tháng ${monthLabel}`} className="grid grid-cols-7 gap-1 sm:gap-2">
            {calendarDays.map((day) => {
              const date = format(day, "yyyy-MM-dd")
              if (!date.startsWith(`${month}-`)) return <li key={date} aria-hidden="true" className="min-h-20 rounded-lg sm:min-h-24" />

              const count = countsByDate.get(date) ?? 0
              const isSelected = date === selectedDate
              const isToday = date === today
              const dateLabel = format(day, "EEEE, d MMMM", { locale: vi })
              const accessibleLabel = `${dateLabel}: ${count} booking${count === 1 ? "" : "s"}${isToday ? ", hôm nay" : ""}${isSelected ? ", ngày đang chọn" : ""}`

              return (
                <li key={date}>
                  <Link
                    href={`${monthHref(month)}&day=${date}`}
                    aria-label={accessibleLabel}
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "flex min-h-20 flex-col justify-between gap-2 rounded-lg border p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-24 sm:p-3",
                      isSelected ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border bg-background hover:border-primary/40 hover:bg-muted/40",
                    )}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className="font-mono text-sm font-medium tabular-nums text-foreground">{format(day, "d")}</span>
                      {isToday && <span aria-hidden="true" className="hidden text-sm text-primary sm:inline">Hôm nay</span>}
                    </span>
                    {count > 0 ? <Badge variant="secondary" className="min-w-8 justify-center self-start font-mono tabular-nums">{count}</Badge> : <span aria-hidden="true" className="text-sm text-muted-foreground">—</span>}
                  </Link>
                </li>
              )
            })}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ngày đang chọn</p>
            <CardTitle className="text-lg capitalize">{selectedDateLabel}</CardTitle>
          </div>
          <Badge variant={selectedBookings > 0 ? "default" : "secondary"} className="shrink-0 font-mono tabular-nums">{selectedBookings} booking</Badge>
        </CardHeader>
        <CardContent className="pt-0">
          <p className="text-sm text-muted-foreground">{selectedBookings > 0 ? `Ngày này hiện có ${selectedBookings} booking.` : "Ngày này chưa có booking."}</p>
        </CardContent>
      </Card>
    </div>
  )
}
