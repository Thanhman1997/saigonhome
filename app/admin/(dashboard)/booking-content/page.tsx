import { BookingPageForm } from "@/components/admin/booking-page-form"
import { getBookingPageContent } from "@/lib/data"

export const metadata = { title: "Booking page content | Admin" }
export const dynamic = "force-dynamic"

export default async function AdminBookingContentPage() {
  const content = await getBookingPageContent()
  return <div className="flex max-w-4xl flex-col gap-6">
    <div>
      <h1 className="text-2xl font-semibold text-foreground">Booking page content</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Edit the image and page text in English, Vietnamese, and Korean. Changes appear on the public booking page.</p>
    </div>
    <BookingPageForm content={content} />
  </div>
}
