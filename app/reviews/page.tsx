import { getApprovedReviews } from "@/lib/data"
import { Header } from "@/components/header"
import { ReviewForm } from "@/components/reviews/review-form"
import { Star } from "lucide-react"
import type { Metadata } from "next"
import { LocalizedReviewList } from "@/components/reviews/localized-review-list"
import { getInvitedBookingId } from "@/lib/review-invitation"
import { getLanguageAlternates } from "@/lib/seo-metadata"
import { getCanonicalSiteUrl } from "@/lib/site-url"
import type { Locale } from "@/lib/i18n/dictionary"

export const dynamic = "force-dynamic"
export const metadata: Metadata = {
  title: "Mobile Massage Reviews in Ho Chi Minh City",
  referrer: "no-referrer",
  description: "Read guest reviews of Lotus Wellness in-room massage and mobile wellness services in Ho Chi Minh City.",
  keywords: ["massage reviews Ho Chi Minh City", "mobile massage reviews HCMC", "Lotus Wellness reviews"],
  alternates: getLanguageAlternates("/reviews", "en"),
  openGraph: { title: "Mobile Massage Reviews in Ho Chi Minh City | Lotus Wellness", description: "Read guest reviews of Lotus Wellness in-room massage and mobile wellness services in Ho Chi Minh City.", url: `${getCanonicalSiteUrl()}/reviews`, type: "website", locale: "en_US", images: [{ url: "/images/spa-hero.png", width: 1024, height: 1024, alt: "Guest reviews for Lotus Wellness mobile massage in Ho Chi Minh City" }] },
}

const pageCopy = {
  en: { kicker: "Guest experiences", title: "Moments of care, shared by our guests.", intro: "Read real experiences from guests who have welcomed Lotus Wellness into their homes.", count: "guest reviews", yourTurn: "Your turn", share: "Share your experience", note: "Reviews are available to guests with a completed booking. Every submission is reviewed before appearing publicly." },
  vi: { kicker: "Trải nghiệm khách hàng", title: "Chia sẻ chân thực từ khách hàng.", intro: "Đọc trải nghiệm của những khách hàng đã sử dụng dịch vụ massage tận nơi của Lotus Wellness.", count: "đánh giá", yourTurn: "Chia sẻ của bạn", share: "Chia sẻ trải nghiệm", note: "Khách hàng đã hoàn tất lịch hẹn có thể gửi đánh giá. Mỗi nội dung sẽ được xem xét trước khi hiển thị công khai." },
  ko: { kicker: "고객 경험", title: "고객이 전하는 편안한 순간.", intro: "Lotus Wellness 방문 마사지 서비스를 이용한 고객들의 실제 경험을 확인하세요.", count: "개 고객 후기", yourTurn: "고객님의 이야기", share: "경험을 공유해 주세요", note: "예약을 완료한 고객만 후기를 남길 수 있습니다. 모든 후기는 공개 전에 검토됩니다." },
} as const

export default async function ReviewsPage({ searchParams, locale = "en" }: { searchParams: Promise<{ invite?: string | string[] }>; locale?: Locale }) {
  const { invite } = await searchParams
  const invitation = typeof invite === "string" && getInvitedBookingId(invite) !== null ? invite : undefined
  const reviews = await getApprovedReviews()
  const localizedReviews = reviews.filter((review) => Boolean(locale === "en" ? review.commentEn : locale === "ko" ? review.commentKo : review.commentVi))
  const average = localizedReviews.length ? (localizedReviews.reduce((sum, review) => sum + review.rating, 0) / localizedReviews.length).toFixed(1) : "5.0"
  const text = pageCopy[locale]
  return <><Header /><main className="min-h-screen bg-background px-5 py-16 text-foreground sm:px-8"><div className="mx-auto flex max-w-5xl flex-col gap-12"><header className="max-w-2xl"><p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">{text.kicker}</p><h1 className="mt-4 text-balance font-serif text-5xl font-light tracking-tight sm:text-7xl">{text.title}</h1><p className="mt-5 text-base leading-7 text-muted-foreground">{text.intro}</p></header><section className="flex flex-wrap items-center gap-6 border-y border-border py-5"><div className="flex items-center gap-2 text-accent">{Array.from({ length: 5 }).map((_, i) => <Star key={i} className="size-5 fill-current" />)}</div><span className="text-lg font-semibold">{average} / 5</span><span className="text-sm text-muted-foreground">{localizedReviews.length} {text.count}</span></section><LocalizedReviewList reviews={localizedReviews} /><section className="grid gap-6 border-t border-border pt-12 lg:grid-cols-[0.7fr_1fr]"><div><p className="text-sm font-semibold uppercase tracking-[0.18em] text-accent">{text.yourTurn}</p><h2 className="mt-3 font-serif text-4xl font-light">{text.share}</h2><p className="mt-4 leading-7 text-muted-foreground">{text.note}</p></div><ReviewForm invitation={invitation} /></section></div></main></>
}
