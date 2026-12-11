import type { Metadata } from "next"
import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { BookingDialog } from "@/components/booking/booking-dialog"
import { BookingLanding } from "@/components/booking/booking-landing"
import { BookingProvider } from "@/lib/booking-context"
import { getAvailableTherapists, getBookingPageContent, getBookingSettings, getContactInfo, getServicesWithDurations } from "@/lib/data"
import { getNavigationSettings } from "@/lib/admin-data"
import { getLanguageAlternates } from "@/lib/seo-metadata"
import { getCanonicalSiteUrl } from "@/lib/site-url"

export const metadata: Metadata = {
  title: "Book Mobile Massage in Ho Chi Minh City",
  description: "Choose a treatment, duration, and appointment time for a professional hotel or home massage in Ho Chi Minh City.",
  keywords: ["book massage Ho Chi Minh City", "hotel massage booking HCMC", "mobile massage appointment"],
  alternates: getLanguageAlternates("/booking", "en"),
  openGraph: { title: "Book Mobile Massage in Ho Chi Minh City | Lotus Wellness", description: "Choose a treatment, duration, and appointment time for a professional hotel or home massage in Ho Chi Minh City.", url: `${getCanonicalSiteUrl()}/booking`, type: "website", locale: "en_US", images: [{ url: "/images/spa-hero.png", width: 1024, height: 1024, alt: "Book mobile massage in Ho Chi Minh City" }] },
}

export const dynamic = "force-dynamic"

export default async function BookingPage() {
  const [services, therapists, contactInfo, navigationSettings, bookingSettings, bookingContent] = await Promise.all([
    getServicesWithDurations(), getAvailableTherapists(), getContactInfo(), getNavigationSettings(), getBookingSettings(), getBookingPageContent(),
  ])

  return (
    <BookingProvider services={services} therapists={therapists} maxGuests={bookingSettings?.maxGuests}>
      <Header navigationSettings={navigationSettings} />
      <main>
        <BookingLanding content={bookingContent} />
      </main>
      <Footer contactInfo={contactInfo} />
      <BookingDialog />
    </BookingProvider>
  )
}
