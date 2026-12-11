const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/
const DATE_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export function isValidAdminBookingMonth(value: unknown): value is string {
  if (typeof value !== "string") return false
  const match = MONTH_PATTERN.exec(value)
  return Boolean(match && Number(match[1]) >= 1900)
}

export function getAdminBookingMonthFromSelection(monthValue: unknown, yearValue: unknown) {
  if (typeof monthValue !== "string" || !/^(0?[1-9]|1[0-2])$/.test(monthValue)) return undefined
  if (typeof yearValue !== "string" || !/^\d{4}$/.test(yearValue)) return undefined

  const month = `${yearValue}-${monthValue.padStart(2, "0")}`
  return isValidAdminBookingMonth(month) ? month : undefined
}

export function getAdminBookingMonthRange(month: string) {
  if (!isValidAdminBookingMonth(month)) throw new Error("Invalid booking calendar month")

  const [year, monthNumber] = month.split("-").map(Number)
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()

  return {
    startDate: `${month}-01`,
    endDate: `${month}-${String(daysInMonth).padStart(2, "0")}`,
    daysInMonth,
  }
}

export function getAdminBookingCalendarSelection(month: string, requestedDate: unknown, today: string) {
  const { startDate, daysInMonth } = getAdminBookingMonthRange(month)
  const isDateInMonth = (value: unknown): value is string => {
    if (typeof value !== "string" || !DATE_PATTERN.test(value) || !value.startsWith(`${month}-`)) return false
    return Number(value.slice(-2)) <= daysInMonth
  }

  if (isDateInMonth(requestedDate)) return requestedDate
  if (isDateInMonth(today)) return today
  return startDate
}
