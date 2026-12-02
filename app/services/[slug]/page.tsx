import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getBookingSettings, getServiceBySlug } from "@/lib/data"
import { formatVnd } from "@/lib/pricing"
import { ServiceBookingCta } from "@/components/sections/service-booking-cta"
import { Header } from "@/components/header"
import { BookingProvider } from "@/lib/booking-context"
import { BookingDialog } from "@/components/booking/booking-dialog"
import { getAvailableTherapists } from "@/lib/data"
import { getCanonicalSiteUrl } from "@/lib/site-url"
import { getLanguageAlternates } from "@/lib/seo-metadata"
import { localizePath } from "@/lib/i18n/routes"
import type { Locale } from "@/lib/i18n/dictionary"

const siteUrl = getCanonicalSiteUrl()

export const dynamic = "force-dynamic"
export const revalidate = 0


export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const service = await getServiceBySlug(slug)
  if (!service) return { title: "Service not found" }
  return {
    title: `${service.nameEn} in Ho Chi Minh City`,
    description: `${service.descEn} Book a professional mobile massage in Ho Chi Minh City with Lotus Wellness.`,
    keywords: [`${service.nameEn} Ho Chi Minh City`, "mobile massage Ho Chi Minh City", "hotel massage HCMC"],
    alternates: getLanguageAlternates(`/services/${service.slug}`, "en"),
    openGraph: { title: `${service.nameEn} | Lotus Wellness`, description: service.descEn, url: `${siteUrl}/services/${service.slug}`, type: "website", locale: "en_US", images: [{ url: "/images/spa-hero.png", width: 1024, height: 1024, alt: `${service.nameEn} mobile massage in Ho Chi Minh City` }] },
  }
}

export default async function ServicePage({ params, locale = "en" }: { params: Promise<{ slug: string }>; locale?: Locale }) {
  const { slug } = await params
  const service = await getServiceBySlug(slug)
  if (!service) notFound()
  const localizedName = locale === "vi" ? service.nameVi || service.nameEn : locale === "ko" ? service.nameKo || service.nameEn : service.nameEn
  const localizedDescription = locale === "vi" ? service.descVi || service.descEn : locale === "ko" ? service.descKo || service.descEn : service.descEn
  const copy = {
    en: { allServices: "← All services", kicker: "Mobile massage in Ho Chi Minh City", intro: "Enjoy thoughtful, private care delivered to your home, hotel, or preferred location in Ho Chi Minh City.", choose: "Choose your session", durationIntro: "Select the duration that fits your schedule. Every session is prepared with privacy, comfort, and professional care in mind.", wherever: "Professional care, wherever you are", body: "Lotus Wellness makes it simple to arrange a calm, professional massage experience at your location. Book online and our team will follow up by email.", minutes: "minutes", offer: "minute session" },
    vi: { allServices: "← Tất cả dịch vụ", kicker: "Massage tận nơi tại TP.HCM", intro: "Tận hưởng dịch vụ chăm sóc riêng tư, chu đáo tại nhà, khách sạn hoặc địa điểm phù hợp ở TP.HCM.", choose: "Chọn thời lượng liệu trình", durationIntro: "Chọn thời lượng phù hợp với lịch trình của bạn. Mỗi liệu trình được chuẩn bị với sự riêng tư, thoải mái và chuyên nghiệp.", wherever: "Chăm sóc chuyên nghiệp tại nơi bạn chọn", body: "Lotus Wellness giúp bạn dễ dàng đặt lịch massage chuyên nghiệp tại địa điểm mong muốn. Đặt trực tuyến và đội ngũ của chúng tôi sẽ liên hệ qua email.", minutes: "phút", offer: "phút trị liệu" },
    ko: { allServices: "← 전체 서비스", kicker: "호치민 출장 마사지", intro: "호치민 호텔, 자택 또는 원하는 장소에서 편안하고 프라이빗한 전문 케어를 받아보세요.", choose: "원하는 시간을 선택하세요", durationIntro: "일정에 맞는 시간을 선택하세요. 모든 세션은 프라이버시와 편안함, 전문적인 케어를 위해 준비됩니다.", wherever: "머무는 곳에서 받는 전문 케어", body: "Lotus Wellness와 함께 원하는 장소에서 편안한 마사지를 간편하게 예약하세요. 온라인 예약 후 이메일로 안내해 드립니다.", minutes: "분", offer: "분 세션" },
  }[locale]
  const image = service.imageUrl || "/images/service-deep-tissue.png"
  const [therapists, bookingSettings] = await Promise.all([getAvailableTherapists(), getBookingSettings()])

  return (
    <BookingProvider services={[service]} therapists={therapists} maxGuests={bookingSettings?.maxGuests}>
    <Header />
    <main className="bg-background">
      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-16 lg:py-24">
        <div>
          <Link href={localizePath("/services", locale)} className="text-lg font-semibold text-foreground hover:underline">{copy.allServices}</Link>
          <p className="mt-10 text-base font-semibold uppercase tracking-widest text-foreground md:text-lg">{copy.kicker}</p>
          <h1 className="mt-4 max-w-3xl text-balance font-sans text-4xl! font-semibold leading-tight tracking-tight text-foreground sm:text-5xl! lg:text-6xl!">{localizedName}</h1>
          <p className="mt-6 max-w-2xl text-pretty text-xl leading-relaxed text-muted-foreground md:text-2xl">{localizedDescription}{" "}{copy.intro}</p>
          <ServiceBookingCta serviceId={service.id} durationMinutes={service.durations[0]?.minutes ?? null} />
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] border border-border shadow-xl">
          <Image src={image} alt={localizedName} fill priority sizes="(min-width: 1024px) 45vw, 94vw" className="object-cover" />
        </div>
      </section>
      <section className="border-y border-border bg-muted px-5 py-16 lg:px-16">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
          <div><h2 className="text-3xl! font-semibold leading-tight md:text-4xl!">{copy.choose}</h2><p className="mt-3 text-lg leading-relaxed text-muted-foreground md:text-xl">{copy.durationIntro}</p></div>
          <div className="grid gap-3 sm:grid-cols-3">{service.durations.map((duration) => <div key={duration.id} className="rounded-2xl border border-border bg-card px-4 py-5"><p className="text-lg text-muted-foreground">{duration.minutes}{" "}{copy.minutes}</p><p className="mt-2 text-2xl font-semibold tracking-tight xl:text-3xl">{formatVnd(duration.priceVnd)}</p></div>)}</div>
        </div>
      </section>
      <section aria-labelledby="service-care-heading" className="mx-auto max-w-4xl px-5 py-16 text-center lg:py-20">
        <h2 id="service-care-heading" className="text-balance font-[Georgia,serif] text-4xl! font-medium leading-tight tracking-tight text-foreground sm:text-5xl!">
          {copy.wherever}
        </h2>
        <p className="mx-auto mt-5 max-w-2xl text-pretty font-sans text-lg leading-relaxed text-foreground md:text-xl">
          {copy.body}
        </p>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Service", name: localizedName, description: localizedDescription, inLanguage: locale, provider: { "@type": "HealthAndBeautyBusiness", name: "Lotus Wellness", url: siteUrl }, areaServed: { "@type": "City", name: "Ho Chi Minh City" }, offers: service.durations.map((d) => ({ "@type": "Offer", price: d.priceVnd, priceCurrency: "VND", description: `${d.minutes} ${copy.offer}` })) }).replace(/</g, "\\u003c") }} />
    </main>
    <BookingDialog />
    </BookingProvider>
  )
}
