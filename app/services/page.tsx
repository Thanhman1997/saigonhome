import { Header } from "@/components/header"
import { Footer } from "@/components/footer"
import { ServicesSection } from "@/components/sections/services"
import { BookingDialog } from "@/components/booking/booking-dialog"
import { BookingProvider } from "@/lib/booking-context"
import { getAvailableTherapists, getBookingSettings, getContactInfo, getServicesWithDurations, getServicesContent } from "@/lib/data"
import type { Metadata } from "next"
import { getNavigationSettings } from "@/lib/admin-data"
import { getLanguageAlternates } from "@/lib/seo-metadata"
import { getCanonicalSiteUrl } from "@/lib/site-url"

export const metadata: Metadata = {
  title: "Mobile Massage Services in Ho Chi Minh City",
  description: "Explore massage treatments delivered to hotels, apartments, and homes across Ho Chi Minh City, with transparent durations and prices.",
  keywords: ["massage services Ho Chi Minh City", "mobile massage services HCMC", "hotel massage Saigon", "in-room massage Vietnam"],
  alternates: getLanguageAlternates("/services", "en"),
  openGraph: { title: "Mobile Massage Services in Ho Chi Minh City | Lotus Wellness", description: "Explore massage treatments delivered to hotels, apartments, and homes across Ho Chi Minh City, with transparent durations and prices.", url: `${getCanonicalSiteUrl()}/services`, type: "website", locale: "en_US", images: [{ url: "/images/spa-hero.png", width: 1024, height: 1024, alt: "Lotus Wellness mobile massage services in Ho Chi Minh City" }] },
}

export const dynamic = "force-dynamic"

export default async function ServicesPage() {
  const [services, therapists, contactInfo, navigationSettings, servicesContent, bookingSettings] = await Promise.all([
    getServicesWithDurations(),
    getAvailableTherapists(),
    getContactInfo(),
    getNavigationSettings(),
    getServicesContent(),
    getBookingSettings(),
  ])

  return (
    <BookingProvider services={services} therapists={therapists} maxGuests={bookingSettings?.maxGuests}>
      <main className="min-h-screen bg-background">
        <Header navigationSettings={navigationSettings} />
        <ServicesSection services={services} content={servicesContent} fullPage />
        <Footer contactInfo={contactInfo} />
      </main>
      <BookingDialog />
    </BookingProvider>
  )
}
