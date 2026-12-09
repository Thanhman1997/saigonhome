"use client"

import Image from "next/image"
import { ArrowDown, ArrowUpRight, CalendarDays, MapPin, Sparkles } from "lucide-react"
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
    imageLabel: "A little time for yourself",
    location: "At your place in Ho Chi Minh City",
    stepsKicker: "YOUR WELLNESS, MADE EASY",
    steps: ["Choose a massage and session length", "Select your preferred date and available time", "Share your location and contact details; our team will confirm your request"],
    note: "Your appointment is confirmed by Lotus Wellness after we review the request.",
  },
  vi: {
    title: "Đặt lịch massage tận nơi",
    intro: "Chọn liệu trình, thời lượng và khung giờ mong muốn để thư giãn tại nhà, căn hộ hoặc khách sạn ở TP.HCM.",
    book: "Chọn dịch vụ và giờ hẹn",
    stepsLink: "Quy trình đặt lịch",
    stepsTitle: "Quy trình đặt lịch rõ ràng, đơn giản",
    imageLabel: "Dành một chút thời gian cho bản thân",
    location: "Thư giãn tận nơi tại TP. Hồ Chí Minh",
    stepsKicker: "THƯ GIÃN THEO CÁCH CỦA BẠN",
    steps: ["Chọn liệu trình massage và thời lượng", "Chọn ngày cùng khung giờ còn trống", "Cung cấp địa điểm và thông tin liên hệ để chúng tôi xác nhận yêu cầu"],
    note: "Lịch hẹn được Lotus Wellness xác nhận sau khi tiếp nhận yêu cầu.",
  },
  ko: {
    title: "원하는 장소에서 마사지 예약",
    intro: "호치민 호텔, 아파트 또는 자택에서 받을 마사지와 시간대를 선택하세요.",
    book: "서비스와 시간 선택하기",
    stepsLink: "예약 진행 방법",
    stepsTitle: "간단하고 명확한 예약 절차",
    imageLabel: "나를 위한 편안한 시간",
    location: "호치민 어디서든 편안하게",
    stepsKicker: "편안한 휴식의 시작",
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
      <section className="bg-header-background text-foreground">
        <div className="mx-auto max-w-7xl px-6 py-8 sm:py-12 lg:px-20 lg:py-16">
          <div className="flex flex-col overflow-hidden rounded-[2rem] bg-background lg:flex-row">
            <div className="flex flex-1 flex-col justify-center px-7 py-10 sm:px-12 sm:py-14 lg:px-14 lg:py-16">
              <p className="text-sm font-semibold tracking-[0.18em] text-primary">LOTUS WELLNESS / BOOKING</p>
              <h1 className="mt-5 max-w-xl text-balance font-serif text-4xl! font-semibold leading-[1.08]! tracking-tight text-foreground sm:text-5xl! xl:text-6xl!">{text.title}</h1>
              <p className="mt-6 max-w-lg text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">{text.intro}</p>
              <div className="mt-8 flex flex-wrap items-center gap-5">
                <BookingCtaButton className="!h-12 !w-auto !px-6" onClick={() => openBooking()}>{text.book}<ArrowUpRight className="ml-2 size-4" aria-hidden="true" /></BookingCtaButton>
                <a href="#booking-steps" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground underline decoration-primary/40 underline-offset-8 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{text.stepsLink}<ArrowDown size={16} aria-hidden="true" /></a>
              </div>
              <div className="mt-10 flex items-center gap-2 border-t border-border pt-5 text-sm font-medium text-muted-foreground">
                <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
                {text.location}
              </div>
            </div>
            <div className="flex flex-col bg-card lg:w-[43%]">
              <div className="relative min-h-72 flex-1 sm:min-h-96">
                <Image src="/images/spa-massage.png" alt="" fill priority sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
              </div>
              <div className="flex items-center justify-between gap-4 px-7 py-5 text-card-foreground sm:px-8">
                <p className="text-sm font-medium">{text.imageLabel}</p>
                <Sparkles className="size-5 shrink-0 text-primary" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </section>
      <section id="booking-steps" aria-labelledby="booking-steps-heading" className="scroll-mt-24 bg-header-background px-6 pb-16 text-foreground lg:px-20 lg:pb-24">
        <div className="mx-auto max-w-6xl border-t border-border pt-12 lg:pt-16">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold tracking-[0.16em] text-primary">{text.stepsKicker}</p>
              <h2 id="booking-steps-heading" className="mt-3 max-w-2xl text-balance font-serif text-3xl! font-semibold leading-tight text-foreground sm:text-4xl!">{text.stepsTitle}</h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">{text.note}</p>
          </div>
          <ol className="mt-9 grid gap-4 md:grid-cols-3">
            {text.steps.map((step, index) => {
              const Icon = [Sparkles, CalendarDays, MapPin][index]
              return (
                <li key={step} className="flex min-h-40 flex-col justify-between gap-6 rounded-2xl bg-card p-6 text-card-foreground">
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex size-10 items-center justify-center rounded-full bg-background text-primary"><Icon className="size-5" aria-hidden="true" /></span>
                    <span className="font-mono text-sm text-primary">{String(index + 1).padStart(2, "0")}</span>
                  </div>
                  <p className="max-w-xs text-base font-medium leading-relaxed">{step}</p>
                </li>
              )
            })}
          </ol>
        </div>
      </section>
    </>
  )
}
