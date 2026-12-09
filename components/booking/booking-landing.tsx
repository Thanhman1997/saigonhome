"use client"

import Image from "next/image"
import { ArrowDown, ArrowUpRight, CalendarDays, MapPin, Sparkles } from "lucide-react"
import { BookingCtaButton } from "@/components/booking/booking-cta-button"
import { useBooking } from "@/lib/booking-context"
import { useLanguage } from "@/lib/i18n/language-provider"
import type { BookingPageContent } from "@/lib/booking-page-content"

export function BookingLanding({ content }: { content: BookingPageContent }) {
  const { locale } = useLanguage()
  const { openBooking } = useBooking()
  const text = content[locale]

  return (
    <>
      <section className="bg-header-background text-foreground">
        <div className="mx-auto max-w-7xl px-6 py-8 sm:py-12 lg:px-20 lg:py-16">
          <div className="flex flex-col overflow-hidden rounded-[2rem] bg-background lg:flex-row">
            <div className="flex flex-1 flex-col justify-center px-7 py-10 sm:px-12 sm:py-14 lg:px-14 lg:py-16">
              <p className="text-sm font-semibold tracking-[0.18em] text-primary">{text.kicker}</p>
              <h1 className="mt-5 max-w-xl text-balance font-serif text-4xl! font-semibold leading-[1.08]! tracking-tight text-foreground sm:text-5xl! xl:text-6xl!">{text.title}</h1>
              <p className="mt-6 max-w-lg text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">{text.intro}</p>
              <div className="mt-8 flex flex-wrap items-center gap-5">
                <BookingCtaButton className="!h-12 !w-auto !px-6" onClick={() => openBooking()}>{text.book}<ArrowUpRight className="ml-2 size-4" aria-hidden="true" /></BookingCtaButton>
                <a href="#booking-steps" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-foreground underline decoration-primary/40 underline-offset-8 transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{text.stepsLink}<ArrowDown size={16} aria-hidden="true" /></a>
              </div>
            </div>
            <div className="relative min-h-72 bg-card sm:min-h-96 lg:w-[43%] lg:shrink-0">
              <Image src={content.imageUrl} alt={text.imageAlt} fill priority sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover" />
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
            {[text.step1, text.step2, text.step3].map((step, index) => {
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
