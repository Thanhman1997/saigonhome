import { z } from "zod"

export const bookingLocaleSchema = z.object({
  kicker: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  intro: z.string().trim().min(1).max(1000),
  book: z.string().trim().min(1).max(100),
  stepsLink: z.string().trim().min(1).max(100),
  stepsKicker: z.string().trim().min(1).max(120),
  stepsTitle: z.string().trim().min(1).max(200),
  step1: z.string().trim().min(1).max(500),
  step2: z.string().trim().min(1).max(500),
  step3: z.string().trim().min(1).max(500),
  note: z.string().trim().min(1).max(500),
  imageAlt: z.string().trim().min(1).max(200),
})

export type BookingLocaleContent = z.infer<typeof bookingLocaleSchema>
export type BookingPageContent = { en: BookingLocaleContent; vi: BookingLocaleContent; ko: BookingLocaleContent; imageUrl: string }
export const BOOKING_CONTENT_KEY = "booking_page_content"
export const DEFAULT_BOOKING_IMAGE = "/images/spa-massage.png"

export const defaultBookingContent: BookingPageContent = {
  imageUrl: DEFAULT_BOOKING_IMAGE,
  en: {
    kicker: "LOTUS WELLNESS / BOOKING",
    title: "Book a massage that comes to you",
    intro: "Choose a treatment, duration, and preferred time for a private massage at your hotel, apartment, or home in Ho Chi Minh City.",
    book: "Choose a service & time",
    stepsLink: "How booking works",
    stepsTitle: "A clear, simple booking process",
    stepsKicker: "YOUR WELLNESS, MADE EASY",
    step1: "Choose a massage and session length",
    step2: "Select your preferred date and available time",
    step3: "Share your location and contact details; our team will confirm your request",
    note: "Your appointment is confirmed by Lotus Wellness after we review the request.",
    imageAlt: "A therapist providing a massage",
  },
  vi: {
    kicker: "LOTUS WELLNESS / ĐẶT LỊCH",
    title: "Đặt lịch massage tận nơi",
    intro: "Chọn liệu trình, thời lượng và khung giờ mong muốn để thư giãn tại nhà, căn hộ hoặc khách sạn ở TP.HCM.",
    book: "Chọn dịch vụ và giờ hẹn",
    stepsLink: "Quy trình đặt lịch",
    stepsTitle: "Quy trình đặt lịch rõ ràng, đơn giản",
    stepsKicker: "THƯ GIÃN THEO CÁCH CỦA BẠN",
    step1: "Chọn liệu trình massage và thời lượng",
    step2: "Chọn ngày cùng khung giờ còn trống",
    step3: "Cung cấp địa điểm và thông tin liên hệ để chúng tôi xác nhận yêu cầu",
    note: "Lịch hẹn được Lotus Wellness xác nhận sau khi tiếp nhận yêu cầu.",
    imageAlt: "Kỹ thuật viên đang thực hiện liệu trình massage",
  },
  ko: {
    kicker: "LOTUS WELLNESS / 예약",
    title: "원하는 장소에서 마사지 예약",
    intro: "호치민 호텔, 아파트 또는 자택에서 받을 마사지와 시간대를 선택하세요.",
    book: "서비스와 시간 선택하기",
    stepsLink: "예약 진행 방법",
    stepsTitle: "간단하고 명확한 예약 절차",
    stepsKicker: "편안한 휴식의 시작",
    step1: "마사지 프로그램과 시간을 선택합니다",
    step2: "원하는 날짜와 예약 가능한 시간을 선택합니다",
    step3: "방문 장소와 연락처를 입력하면 예약 요청이 접수됩니다",
    note: "요청 내용을 확인한 후 Lotus Wellness가 예약을 확정해 드립니다.",
    imageAlt: "마사지 서비스를 제공하는 테라피스트",
  },
}

export function isBookingImageUrl(value: string): boolean {
  if (value.length > 2048) return false
  if (/^\/api\/image\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return true
  if (/^\/images\/[a-zA-Z0-9_./-]+$/.test(value) && !value.includes("..")) return true
  try {
    const url = new URL(value, "https://lotus-wellness.invalid")
    if (url.origin === "https://lotus-wellness.invalid" && url.pathname === "/api/media") {
      return Boolean(url.searchParams.get("pathname")?.startsWith("lotus-wellness/")) && [...url.searchParams.keys()].every((key) => key === "pathname")
    }
    return url.protocol === "https:" && url.hostname === "hebbkx1anhila5yf.public.blob.vercel-storage.com" && !url.username && !url.password
  } catch {
    return false
  }
}

export function parseBookingPageContent(row: { valueEn: string; valueVi: string; valueKo: string } | undefined): BookingPageContent {
  if (!row) return defaultBookingContent
  function parse(raw: string, fallback: BookingLocaleContent) {
    try {
      const result = bookingLocaleSchema.safeParse(JSON.parse(raw))
      return result.success ? result.data : fallback
    } catch { return fallback }
  }
  let imageUrl = DEFAULT_BOOKING_IMAGE
  try {
    const image = JSON.parse(row.valueEn).imageUrl
    if (typeof image === "string" && isBookingImageUrl(image)) imageUrl = image
  } catch { /* Existing content may not yet be configured. */ }
  return { en: parse(row.valueEn, defaultBookingContent.en), vi: parse(row.valueVi, defaultBookingContent.vi), ko: parse(row.valueKo, defaultBookingContent.ko), imageUrl }
}
