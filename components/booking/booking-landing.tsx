"use client"

import { ArrowDown } from "lucide-react"
import { useLanguage } from "@/lib/i18n/language-provider"

const copy = {
  en: { title: "Book your massage", intro: "Explore our treatments, see prices and durations, and choose an appointment at your home or hotel.", services: "Explore services" },
  vi: { title: "Đặt lịch massage", intro: "Xem đầy đủ dịch vụ, thời lượng và giá, rồi chọn lịch massage tại nhà hoặc khách sạn.", services: "Xem các dịch vụ" },
  ko: { title: "마사지 예약", intro: "서비스별 가격과 소요 시간을 확인하고 자택이나 호텔에서 받을 마사지를 예약하세요.", services: "서비스 둘러보기" },
}

export function BookingLanding() {
  const { locale } = useLanguage()
  const text = copy[locale]

  return (
    <section className="border-b border-border bg-background">
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-6 py-10 md:flex-row md:items-center md:justify-between lg:px-20 lg:py-16">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold tracking-widest text-primary">LOTUS WELLNESS / BOOKING</p>
          <h1 className="mt-3 text-balance font-serif text-5xl! font-semibold text-foreground sm:text-6xl! lg:text-7xl!">{text.title}</h1>
          <p className="mt-4 max-w-lg text-pretty text-lg leading-relaxed text-muted-foreground">{text.intro}</p>
          <a href="#services" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{text.services}<ArrowDown size={16} aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  )
}
