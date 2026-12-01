"use client"

import { ArrowDown } from "lucide-react"
import { BookingCtaButton } from "@/components/booking/booking-cta-button"
import { useBooking } from "@/lib/booking-context"
import { useLanguage } from "@/lib/i18n/language-provider"

const copy = {
  en: {
    title: "Book a massage that comes to you",
    intro: "Choose a treatment, duration, and preferred time for a private massage at your hotel, apartment, or home in Ho Chi Minh City.",
    book: "Choose a service & time",
    stepsLink: "How booking works",
    stepsTitle: "A clear, simple booking process",
    steps: ["Choose a massage and session length", "Select your preferred date and available time", "Share your location and contact details; our team will confirm your request"],
    note: "Your appointment is confirmed by Lotus Wellness after we review the request.",
  },
  vi: {
    title: "Đặt lịch massage tận nơi",
    intro: "Chọn liệu trình, thời lượng và khung giờ mong muốn để thư giãn tại nhà, căn hộ hoặc khách sạn ở TP.HCM.",
    book: "Chọn dịch vụ và giờ hẹn",
    stepsLink: "Quy trình đặt lịch",
    stepsTitle: "Quy trình đặt lịch rõ ràng, đơn giản",
    steps: ["Chọn liệu trình massage và thời lượng", "Chọn ngày cùng khung giờ còn trống", "Cung cấp địa điểm và thông tin liên hệ để chúng tôi xác nhận yêu cầu"],
    note: "Lịch hẹn được Lotus Wellness xác nhận sau khi tiếp nhận yêu cầu.",
  },
  ko: {
    title: "원하는 장소에서 마사지 예약",
    intro: "호치민 호텔, 아파트 또는 자택에서 받을 마사지와 시간대를 선택하세요.",
    book: "서비스와 시간 선택하기",
    stepsLink: "예약 진행 방법",
    stepsTitle: "간단하고 명확한 예약 절차",
    steps: ["마사지 프로그램과 시간을 선택합니다", "원하는 날짜와 예약 가능한 시간을 선택합니다", "방문 장소와 연락처를 입력하면 예약 요청이 접수됩니다"],
    note: "요청 내용을 확인한 후 Lotus Wellness가 예약을 확정해 드립니다.",
  },
} as const

export function BookingLanding() {
  const { locale } = useLanguage()
  const { openBooking } = useBooking()
  const text = copy[locale]

  return (
    <>
      <section className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-6 py-10 md:flex-row md:items-center md:justify-between lg:px-20 lg:py-16">
          <div className="max-w-3xl">
            <p className="text-sm font-semibold tracking-widest text-primary">LOTUS WELLNESS / BOOKING</p>
            <h1 className="mt-3 text-balance font-serif text-5xl! font-semibold text-foreground sm:text-6xl! lg:text-7xl!">{text.title}</h1>
            <p className="mt-4 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground">{text.intro}</p>
            <div className="mt-6 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:items-center sm:gap-4">
              <BookingCtaButton className="!w-full !px-5 sm:!w-auto" onClick={() => openBooking()}>{text.book}</BookingCtaButton>
              <a href="#booking-steps" className="inline-flex min-h-11 items-center gap-2 font-medium text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{text.stepsLink}<ArrowDown size={16} aria-hidden="true" /></a>
            </div>
          </div>
        </div>
      </section>
      <section id="booking-steps" aria-labelledby="booking-steps-heading" className="mx-auto max-w-7xl px-6 py-12 lg:px-20 lg:py-16">
        <h2 id="booking-steps-heading" className="text-balance font-serif text-3xl font-semibold text-foreground sm:text-4xl">{text.stepsTitle}</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {text.steps.map((step, index) => <li key={step} className="flex min-h-36 gap-4 rounded-2xl border border-border bg-card p-5 text-base leading-relaxed text-foreground"><span className="font-mono text-sm font-semibold text-primary">{String(index + 1).padStart(2, "0")}</span><span>{step}</span></li>)}
        </ol>
        <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{text.note}</p>
      </section>
    </>
  )
}
