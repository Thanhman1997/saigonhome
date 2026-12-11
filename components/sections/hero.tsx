"use client"

import Image from "next/image"
import { useState } from "react"
import { ArrowDown, ShieldCheck } from "lucide-react"
import { useLanguage, pickLocalized } from "@/lib/i18n/language-provider"
import { useBooking } from "@/lib/booking-context"
import type { heroContent } from "@/lib/db/schema"
import { BookingCtaButton } from "@/components/booking/booking-cta-button"

type Hero = typeof heroContent.$inferSelect | null

export function HeroSection({ hero }: { hero: Hero }) {
  const { t, locale } = useLanguage()
  const { openBooking } = useBooking()
  const [imageRatio, setImageRatio] = useState<number | null>(null)
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const content = hero ?? {
    imageUrl: "/images/spa-hero.png", visible: true,
    kickerEn: t.hero.kicker, kickerKo: t.hero.kicker, kickerVi: t.hero.kicker,
    titleLine1En: t.hero.titleLine1, titleLine1Ko: t.hero.titleLine1, titleLine1Vi: t.hero.titleLine1,
    titleLine2En: t.hero.titleLine2, titleLine2Ko: t.hero.titleLine2, titleLine2Vi: t.hero.titleLine2,
    subtitleEn: t.hero.subtitle, subtitleKo: t.hero.subtitle, subtitleVi: t.hero.subtitle,
    ctaEn: t.hero.cta, ctaKo: t.hero.cta, ctaVi: t.hero.cta,
  }
  const localized = (en: string, ko: string, vi: string) => pickLocalized({ en, ko, vi }, locale)
  const isFallbackImage = failedImage === content.imageUrl

  return (
    <section id="top" className="overflow-hidden bg-card text-foreground">
      <div className="mx-auto grid max-w-[88rem] gap-8 px-6 sm:px-8 lg:px-16 xl:px-20">
        <div className="relative -mx-6 w-[calc(100%+3rem)] overflow-hidden bg-card sm:-mx-8 sm:w-[calc(100%+4rem)] lg:-mx-16 lg:w-[calc(100%+8rem)] xl:-mx-20 xl:w-[calc(100%+10rem)]" style={{ aspectRatio: isFallbackImage ? "1280 / 655" : imageRatio ?? "1280 / 655" }}><Image src={isFallbackImage ? "/images/spa-hero.png" : content.imageUrl} alt="Lotus Wellness mobile massage in a private home" fill priority sizes="(min-width: 1408px) 88rem, 100vw" onError={() => { setImageRatio(null); setFailedImage(content.imageUrl) }} onLoad={(event) => { const image = event.currentTarget; if (!isFallbackImage && image.naturalWidth && image.naturalHeight) setImageRatio(image.naturalWidth / image.naturalHeight) }} className={`${isFallbackImage ? "object-cover" : "object-contain"} object-center saturate-110`} /></div>
        <div className="@container flex w-full max-w-4xl flex-col justify-center py-8 sm:py-10 lg:py-12">
          {content.visible && <>
            <div className={`reveal-up mb-7 flex w-fit max-w-full items-center gap-3 whitespace-nowrap font-sans text-[clamp(0.625rem,2.8cqi,1.125rem)] font-medium tracking-[0.08em] text-accent ${locale === "ko" ? "font-korean-sans not-italic tracking-wide" : ""}`}><ShieldCheck className="size-5 shrink-0" />{localized(content.kickerEn, content.kickerKo, content.kickerVi)}</div>
            <h1 className={`w-full max-w-3xl whitespace-nowrap font-sans font-normal leading-tight tracking-[-0.035em] ${locale === "ko" ? "font-korean-sans" : ""}`} style={{ fontSize: "clamp(1.125rem, 8cqi, 3.75rem)" }}>{localized(content.titleLine1En, content.titleLine1Ko, content.titleLine1Vi)}<br /><span className="font-inherit text-accent capitalize">{localized(content.titleLine2En, content.titleLine2Ko, content.titleLine2Vi)}</span></h1>
            <p className="reveal-up reveal-delay-2 mt-7 max-w-xl text-pretty text-lg leading-relaxed text-muted-foreground sm:text-xl">{localized(content.subtitleEn, content.subtitleKo, content.subtitleVi)}</p>
            <div className="reveal-up reveal-delay-3 mt-10 flex flex-wrap items-center gap-4"><BookingCtaButton onClick={() => openBooking()} className="shrink-0">{locale === "en" ? "BOOK NOW" : localized(content.ctaEn, content.ctaKo, content.ctaVi)}</BookingCtaButton><a href="#about" className="flex items-center gap-2 text-base font-medium text-foreground sm:text-lg"><ArrowDown className="size-5" />{t.hero.hours}</a></div>
          </>}
        </div>
      </div>
    </section>
  )
}
