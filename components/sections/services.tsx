"use client"

import { useState } from "react"
import Link from "next/link"
import { useLanguage, pickLocalized } from "@/lib/i18n/language-provider"
import { localizePath } from "@/lib/i18n/routes"
import { useBooking, type ServiceWithDurations } from "@/lib/booking-context"
function formatServicePrice(priceVnd: number, locale: "en" | "ko" | "vi") {
  const price = new Intl.NumberFormat("en-US").format(priceVnd).replaceAll(",", " ")
  return `${price} ${locale === "vi" ? "VNĐ" : "VND"}`
}
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { BookingCtaButton } from "@/components/booking/booking-cta-button"

const fallbackImages: Record<string, { src: string; flag: string }> = {
  thai: { src: "/images/service-thai.png", flag: "TH" },
  swedish: { src: "/images/service-swedish.png", flag: "SE" },
  vietnamese: { src: "/images/service-vietnamese.png", flag: "VN" },
  aroma: { src: "/images/service-aroma.png", flag: "AR" },
  "deep-tissue": { src: "/images/service-deep-tissue.png", flag: "DT" },
  "hot-stone": { src: "/images/service-hot-stone.png", flag: "HS" },
  reflexology: { src: "/images/service-reflexology.png", flag: "RF" },
  "office-syndrome": { src: "/images/service-office-syndrome.png", flag: "OS" },
  "traveler-recover": { src: "/images/service-traveler-recovery.png", flag: "TR" },
  "mens-tress-relief": { src: "/images/service-office-syndrome.png", flag: "MR" },
  "men-full-body": { src: "/images/service-deep-tissue.png", flag: "FB" },
}

function imageForService(service: ServiceWithDurations) {
  return fallbackImages[service.slug] ?? { src: "/images/service-thai.png", flag: "LW" }
}

function ServiceCardImage({ image, fallback, alt, icon }: { image: string | null | undefined; fallback: string; alt: string; icon: string }) {
  const [failedSources, setFailedSources] = useState<Set<string>>(() => new Set())
  const displayImage = image && !failedSources.has(image) ? image : !failedSources.has(fallback) ? fallback : null
  const handleImageError = (source: string) => {
    setFailedSources((current) => {
      const next = new Set(current)
      next.add(source)
      return next
    })
  }

  return (
    <div className="relative mb-2 aspect-video overflow-hidden rounded-[0.9rem] bg-secondary">
      {displayImage ? (
        <>
          <Image src={displayImage} alt="" fill loading="lazy" aria-hidden="true" onError={() => handleImageError(displayImage)} className="scale-110 object-cover blur-md opacity-60" sizes="(min-width: 1024px) 20vw, (min-width: 640px) 45vw, 92vw" />
          <Image src={displayImage} alt={alt} fill loading="lazy" onError={() => handleImageError(displayImage)} className="z-10 object-contain" sizes="(min-width: 1024px) 20vw, (min-width: 640px) 45vw, 92vw" />
        </>
      ) : <span className="absolute inset-0 grid place-items-center text-4xl" aria-hidden="true">{icon}</span>}
    </div>
  )
}

type ServicesContent = { kickerEn: string; kickerKo: string; kickerVi: string; titleEn: string; titleKo: string; titleVi: string; subtitleEn: string; subtitleKo: string; subtitleVi: string }

function withServiceCount(text: string, count: number, locale: "en" | "ko" | "vi") {
  if (locale === "ko") return text.replace(/\d+가지/, `${count}가지`)
  if (locale === "vi") return text.replace(/Mười một|Chín|Nine|Eleven/i, count === 11 ? "Mười một" : String(count))
  return text.replace(/Nine|Eleven|\d+/i, String(count))
}

export function ServicesSection({ services, featured = services.slice(0, 3), fullPage = false, content, headingLevel }: { services: ServiceWithDurations[]; featured?: ServiceWithDurations[]; fullPage?: boolean; content?: ServicesContent | null; headingLevel?: "h1" | "h2" }) {
  const { t, locale } = useLanguage()
  const [showAll, setShowAll] = useState(false)
  const displayedServices = fullPage ? services : showAll ? services : featured
  const { openBooking } = useBooking()
  const servicesContent = content ?? { kickerEn: t.services.kicker, kickerKo: t.services.kicker, kickerVi: t.services.kicker, titleEn: t.services.title, titleKo: t.services.title, titleVi: t.services.title, subtitleEn: t.services.subtitle, subtitleKo: t.services.subtitle, subtitleVi: t.services.subtitle }
  const localizedContent = (en: string, ko: string, vi: string) => pickLocalized({ en, ko, vi }, locale)
  const SectionTitle = headingLevel ?? (fullPage ? "h1" : "h2")
  const detailsLabel = locale === "ko" ? "서비스 자세히 보기" : locale === "vi" ? "Xem chi tiết" : "View details"
  const luxuryFont = locale === "ko" ? "font-korean-serif" : "font-[family-name:var(--font-cormorant),Georgia,serif] [font-variant-numeric:lining-nums]"

  return (
    <section id="services" className="scroll-mt-24 bg-header-background py-12 lg:py-16">
      <div className="mx-auto max-w-[80rem] px-8 lg:px-20">
        <div className="mx-auto max-w-3xl text-center">
          {t.services.kicker ? <p className="section-heading text-center text-accent">{localizedContent(servicesContent.kickerEn, servicesContent.kickerKo, servicesContent.kickerVi)}</p> : null}
          <SectionTitle className="mt-4 text-center text-balance text-[24px]! font-semibold leading-snug tracking-tight text-foreground">{localizedContent(servicesContent.titleEn, servicesContent.titleKo, servicesContent.titleVi)}</SectionTitle>
          <p className="mx-auto mt-4 max-w-3xl text-center font-sans text-lg font-normal leading-relaxed text-muted-foreground">{withServiceCount(localizedContent(servicesContent.subtitleEn, servicesContent.subtitleKo, servicesContent.subtitleVi), services.length, locale)}</p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {displayedServices.map((service) => {
            const localizedName = pickLocalized({ en: service.nameEn, ko: service.nameKo, vi: service.nameVi }, locale)
            const name = localizedName
            const desc = pickLocalized({ en: service.descEn, ko: service.descKo, vi: service.descVi }, locale)
            const fallback = imageForService(service)
            const image = service.imageUrl || fallback?.src

            return (
              <article key={service.id} className="reveal-up flex flex-col justify-between gap-2 rounded-[1rem] border border-border/50 bg-card p-2 shadow-[0_12px_36px_-32px_rgba(92,48,20,0.5)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_20px_48px_-30px_rgba(92,48,20,0.48)] sm:p-3">
                <div>
                  <ServiceCardImage key={`${image ?? ""}:${fallback.src}`} image={image} fallback={fallback.src} alt={name} icon={service.icon} />
                  <div className="px-1">
                    <h3 className={`${luxuryFont} whitespace-nowrap text-center font-bold leading-tight tracking-tight ${locale === "en" ? "text-[22px]!" : "text-sm! md:text-lg!"}`}>{name}</h3>
                    <p className="mt-2 text-base leading-relaxed text-muted-foreground">{desc}</p>
                    <div className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3">
                      {service.durations.map((d) => <div key={d.id} className={`${luxuryFont} grid grid-cols-[6.5rem_1fr] items-baseline gap-3 text-xl leading-snug`}><span className="font-medium text-muted-foreground">{d.minutes} {locale === "en" ? "mins" : locale === "ko" ? "분" : "phút"}</span><span className="font-bold tracking-wide text-foreground">{formatServicePrice(d.priceVnd, locale)}</span></div>)}
                    </div>
                    <Link href={localizePath(`/services/${service.slug}`, locale)} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{detailsLabel}</Link>
                  </div>
                </div>
                <BookingCtaButton onClick={() => openBooking({ serviceId: service.id, durationMinutes: service.durations[0]?.minutes ?? null })} className="mt-3 self-center">{t.services.book}</BookingCtaButton>
              </article>
            )
          })}
        </div>
        {!fullPage && !showAll && services.length > featured.length && <div className="mt-10 flex justify-center"><Button type="button" variant="outline" onClick={() => setShowAll(true)} className="rounded-full border-primary px-6 py-3 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground">{t.services.viewAll}</Button></div>}
      </div>
    </section>
  )
}
