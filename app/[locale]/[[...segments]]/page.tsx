import type { Metadata } from "next"
import type { ReactNode } from "react"
import { notFound } from "next/navigation"
import HomePage from "@/app/page"
import BookingPage from "@/app/booking/page"
import ServicesPage from "@/app/services/page"
import ServicePage from "@/app/services/[slug]/page"
import ReviewsPage from "@/app/reviews/page"
import PrivacyPage from "@/app/privacy/page"
import TermsPage from "@/app/terms/page"
import type { Locale } from "@/lib/i18n/dictionary"
import { LanguageProvider } from "@/lib/i18n/language-provider"
import { isLocale } from "@/lib/i18n/routes"
import { getServiceBySlug } from "@/lib/data"
import { getLanguageAlternates, localizedUrl, openGraphLocales } from "@/lib/seo-metadata"

type RouteParams = Promise<{ locale: string; segments?: string[] }>
type PageProps = {
  params: RouteParams
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

type PageCopy = { title: string; description: string; keywords: string[]; socialAlt: string }

const pageCopy: Record<Locale, Record<string, PageCopy>> = {
  en: {
    home: {
      title: "Mobile Massage in Ho Chi Minh City",
      description: "Book professional in-room massage in Ho Chi Minh City. Lotus Wellness brings experienced therapists to hotels, apartments, and homes.",
      keywords: ["mobile massage Ho Chi Minh City", "hotel room massage Ho Chi Minh City", "in-room massage HCMC", "home massage Ho Chi Minh City"],
      socialAlt: "Professional mobile massage in Ho Chi Minh City by Lotus Wellness",
    },
    booking: {
      title: "Book Mobile Massage in Ho Chi Minh City",
      description: "Choose a massage treatment, preferred duration, and appointment time for a professional hotel or home massage in Ho Chi Minh City.",
      keywords: ["book massage Ho Chi Minh City", "hotel massage booking HCMC", "mobile massage appointment"],
      socialAlt: "Book a mobile massage appointment with Lotus Wellness in Ho Chi Minh City",
    },
    services: {
      title: "Mobile Massage Services in Ho Chi Minh City",
      description: "Explore massage treatments delivered to hotels, apartments, and homes across Ho Chi Minh City, with transparent durations and prices.",
      keywords: ["massage services Ho Chi Minh City", "mobile massage services HCMC", "hotel massage Saigon", "in-room massage Vietnam"],
      socialAlt: "Lotus Wellness mobile massage services in Ho Chi Minh City",
    },
    reviews: {
      title: "Mobile Massage Reviews in Ho Chi Minh City",
      description: "Read guest reviews of Lotus Wellness in-room massage and mobile wellness services in Ho Chi Minh City.",
      keywords: ["massage reviews Ho Chi Minh City", "mobile massage reviews HCMC", "Lotus Wellness reviews"],
      socialAlt: "Guest reviews for Lotus Wellness mobile massage in Ho Chi Minh City",
    },
    privacy: {
      title: "Privacy Policy",
      description: "Learn how Lotus Wellness uses information submitted for bookings and enquiries about mobile massage in Ho Chi Minh City.",
      keywords: ["Lotus Wellness privacy policy"],
      socialAlt: "Lotus Wellness privacy policy",
    },
    terms: {
      title: "Terms of Service",
      description: "Review the terms for requesting and booking Lotus Wellness mobile massage services in Ho Chi Minh City.",
      keywords: ["Lotus Wellness terms of service"],
      socialAlt: "Lotus Wellness terms of service",
    },
  },
  vi: {
    home: {
      title: "Massage Tận Nơi Tại TP.HCM",
      description: "Đặt massage chuyên nghiệp tại nhà, căn hộ hoặc khách sạn ở TP.HCM. Chọn liệu trình và khung giờ phù hợp cùng Lotus Wellness.",
      keywords: ["massage tận nơi TP.HCM", "massage tại nhà TPHCM", "massage khách sạn Sài Gòn", "massage lưu động TP.HCM"],
      socialAlt: "Dịch vụ massage tận nơi chuyên nghiệp tại TP.HCM của Lotus Wellness",
    },
    booking: {
      title: "Đặt Lịch Massage Tận Nơi TP.HCM",
      description: "Chọn liệu trình massage, thời lượng và khung giờ cho lịch hẹn tại nhà hoặc khách sạn ở TP.HCM.",
      keywords: ["đặt lịch massage TP.HCM", "đặt massage tại nhà", "đặt massage khách sạn Sài Gòn"],
      socialAlt: "Đặt lịch massage tận nơi với Lotus Wellness tại TP.HCM",
    },
    services: {
      title: "Dịch Vụ Massage Tại Nhà Và Khách Sạn TP.HCM",
      description: "Khám phá các liệu trình massage tận nơi tại nhà, căn hộ và khách sạn ở TP.HCM, kèm thời lượng và giá rõ ràng.",
      keywords: ["dịch vụ massage tận nơi TP.HCM", "massage tại nhà Sài Gòn", "massage khách sạn TP.HCM", "dịch vụ massage lưu động"],
      socialAlt: "Các dịch vụ massage tận nơi của Lotus Wellness tại TP.HCM",
    },
    reviews: {
      title: "Đánh Giá Massage Tận Nơi Tại TP.HCM",
      description: "Đọc chia sẻ của khách hàng về dịch vụ massage tại nhà và khách sạn của Lotus Wellness ở TP.HCM.",
      keywords: ["đánh giá massage TP.HCM", "review massage tại nhà", "đánh giá Lotus Wellness"],
      socialAlt: "Đánh giá của khách hàng về dịch vụ massage Lotus Wellness tại TP.HCM",
    },
    privacy: {
      title: "Chính Sách Quyền Riêng Tư",
      description: "Tìm hiểu cách Lotus Wellness sử dụng thông tin được gửi khi đặt lịch và liên hệ về dịch vụ massage tại TP.HCM.",
      keywords: ["chính sách quyền riêng tư Lotus Wellness"],
      socialAlt: "Chính sách quyền riêng tư của Lotus Wellness",
    },
    terms: {
      title: "Điều Khoản Dịch Vụ",
      description: "Xem điều khoản khi yêu cầu và đặt dịch vụ massage tận nơi của Lotus Wellness tại TP.HCM.",
      keywords: ["điều khoản dịch vụ Lotus Wellness"],
      socialAlt: "Điều khoản dịch vụ Lotus Wellness",
    },
  },
  ko: {
    home: {
      title: "호치민 출장 마사지",
      description: "호치민 호텔, 아파트, 자택으로 전문 마사지 테라피스트가 방문합니다. Lotus Wellness에서 원하는 서비스를 확인하고 예약하세요.",
      keywords: ["호치민 출장 마사지", "호치민 호텔 마사지", "호치민 방문 마사지", "호치민 홈 마사지"],
      socialAlt: "Lotus Wellness의 호치민 전문 출장 마사지 서비스",
    },
    booking: {
      title: "호치민 출장 마사지 예약",
      description: "호치민 호텔이나 자택에서 받을 마사지 종류와 시간을 선택해 예약 요청을 보내세요.",
      keywords: ["호치민 마사지 예약", "호치민 호텔 마사지 예약", "호치민 출장 마사지 예약"],
      socialAlt: "Lotus Wellness 호치민 출장 마사지 예약",
    },
    services: {
      title: "호치민 출장 마사지 서비스",
      description: "호텔, 아파트, 자택으로 방문하는 마사지 프로그램을 확인하고 소요 시간과 가격을 비교해 보세요.",
      keywords: ["호치민 출장 마사지 서비스", "호치민 호텔 마사지", "호치민 방문 마사지", "사이공 마사지"],
      socialAlt: "Lotus Wellness의 호치민 출장 마사지 프로그램",
    },
    reviews: {
      title: "호치민 출장 마사지 후기",
      description: "Lotus Wellness의 호치민 호텔 및 자택 방문 마사지 서비스를 이용한 고객 후기를 확인하세요.",
      keywords: ["호치민 마사지 후기", "호치민 출장 마사지 후기", "Lotus Wellness 후기"],
      socialAlt: "Lotus Wellness 호치민 마사지 이용 후기",
    },
    privacy: {
      title: "개인정보 처리방침",
      description: "호치민 출장 마사지 예약 및 문의 과정에서 Lotus Wellness가 개인정보를 사용하는 방법을 안내합니다.",
      keywords: ["Lotus Wellness 개인정보 처리방침"],
      socialAlt: "Lotus Wellness 개인정보 처리방침",
    },
    terms: {
      title: "서비스 이용약관",
      description: "호치민 Lotus Wellness 출장 마사지 서비스 요청 및 예약에 적용되는 이용약관을 확인하세요.",
      keywords: ["Lotus Wellness 서비스 이용약관"],
      socialAlt: "Lotus Wellness 서비스 이용약관",
    },
  },
}

function resolvePageKey(segments: string[]) {
  if (segments.length === 0) return "home"
  if (segments.length === 1 && ["booking", "services", "reviews", "privacy", "terms"].includes(segments[0])) return segments[0]
  if (segments.length === 2 && segments[0] === "services") return `service:${segments[1]}`
  return null
}

function getLocalizedServiceText(service: NonNullable<Awaited<ReturnType<typeof getServiceBySlug>>>, locale: Locale) {
  const name = locale === "vi" ? service.nameVi || service.nameEn : locale === "ko" ? service.nameKo || service.nameEn : service.nameEn
  const description = locale === "vi" ? service.descVi || service.descEn : locale === "ko" ? service.descKo || service.descEn : service.descEn
  const additions = {
    en: "Book this professional mobile massage at your hotel, apartment, or home in Ho Chi Minh City.",
    vi: "Đặt liệu trình massage chuyên nghiệp này tại nhà, căn hộ hoặc khách sạn ở TP.HCM.",
    ko: "호치민 호텔, 아파트 또는 자택에서 받을 수 있는 전문 방문 마사지입니다.",
  }
  const keywords = {
    en: [`${name} Ho Chi Minh City`, "mobile massage Ho Chi Minh City", "hotel massage HCMC"],
    vi: [`${name} TP.HCM`, "massage tận nơi TP.HCM", "massage khách sạn Sài Gòn"],
    ko: [`호치민 ${name}`, "호치민 출장 마사지", "호치민 호텔 마사지"],
  }
  return {
    title: locale === "en" ? `${name} in Ho Chi Minh City` : locale === "vi" ? `${name} tại TP.HCM` : `호치민 ${name}`,
    description: `${description} ${additions[locale]}`,
    keywords: keywords[locale],
    socialAlt: locale === "en" ? `${name} mobile massage in Ho Chi Minh City` : locale === "vi" ? `${name} tại TP.HCM` : `호치민 ${name} 방문 마사지`,
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale: rawLocale, segments = [] } = await params
  if (!isLocale(rawLocale)) notFound()
  const locale = rawLocale
  const routeKey = resolvePageKey(segments)
  if (!routeKey) notFound()

  const path = segments.length ? `/${segments.join("/")}` : "/"
  let content = pageCopy[locale][routeKey]
  if (routeKey.startsWith("service:")) {
    const service = await getServiceBySlug(routeKey.slice("service:".length))
    if (!service) notFound()
    content = getLocalizedServiceText(service, locale)
  }
  if (!content) notFound()

  const imagePath = `/${locale}/opengraph-image`
  const pageUrl = localizedUrl(path, locale)
  const openGraphTitle = `${content.title} | Lotus Wellness`
  return {
    title: content.title,
    description: content.description,
    keywords: content.keywords,
    alternates: getLanguageAlternates(path, locale),
    openGraph: {
      title: openGraphTitle,
      description: content.description,
      url: pageUrl,
      siteName: "Lotus Wellness",
      type: "website",
      locale: openGraphLocales[locale],
      images: [{ url: imagePath, width: 1200, height: 630, alt: content.socialAlt }],
    },
    twitter: { card: "summary_large_image", title: openGraphTitle, description: content.description, images: [imagePath] },
  }
}

export default async function LocalizedPage({ params, searchParams }: PageProps) {
  const { locale: rawLocale, segments = [] } = await params
  if (!isLocale(rawLocale)) notFound()
  const locale = rawLocale
  const routeKey = resolvePageKey(segments)
  if (!routeKey) notFound()
  const path = segments.length ? `/${segments.join("/")}` : "/"
  const pageName = routeKey.startsWith("service:")
    ? getLocalizedServiceText((await getServiceBySlug(routeKey.slice("service:".length))) ?? notFound(), locale).title
    : pageCopy[locale][routeKey]?.title
  if (!pageName) notFound()

  let content: ReactNode
  if (routeKey === "home") content = <HomePage />
  else if (routeKey === "booking") content = <BookingPage />
  else if (routeKey === "services") content = <ServicesPage />
  else if (routeKey === "reviews") {
    const query = (await searchParams) ?? {}
    content = <ReviewsPage locale={locale} searchParams={Promise.resolve({ invite: query.invite })} />
  } else if (routeKey === "privacy") content = <PrivacyPage locale={locale} />
  else if (routeKey === "terms") content = <TermsPage locale={locale} />
  else {
    const slug = routeKey.slice("service:".length)
    content = <ServicePage params={Promise.resolve({ slug })} locale={locale} />
  }

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: pageName,
    url: localizedUrl(path, locale),
    inLanguage: locale,
    isPartOf: { "@type": "WebSite", name: "Lotus Wellness", url: "https://lotuswellness.app" },
  }

  return (
    <LanguageProvider key={locale} defaultLocale={locale}>
      <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
        {content}
      </>
    </LanguageProvider>
  )
}
