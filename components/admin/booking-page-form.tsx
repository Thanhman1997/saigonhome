"use client"

import { useActionState, useState } from "react"
import { updateBookingPageContent } from "@/app/actions/booking-page-content"
import { ImageUpload } from "@/components/admin/image-upload"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { BookingPageContent, BookingLocaleContent } from "@/lib/booking-page-content"

const fields: { key: keyof BookingLocaleContent; label: string; max: number; multiline?: boolean }[] = [
  { key: "kicker", label: "Heading label", max: 120 },
  { key: "title", label: "Title", max: 200 },
  { key: "intro", label: "Introduction", max: 1000, multiline: true },
  { key: "book", label: "Booking button", max: 100 },
  { key: "stepsLink", label: "Steps link", max: 100 },
  { key: "stepsKicker", label: "Steps label", max: 120 },
  { key: "stepsTitle", label: "Steps heading", max: 200 },
  { key: "step1", label: "Step 1", max: 500, multiline: true },
  { key: "step2", label: "Step 2", max: 500, multiline: true },
  { key: "step3", label: "Step 3", max: 500, multiline: true },
  { key: "note", label: "Confirmation note", max: 500, multiline: true },
  { key: "imageAlt", label: "Image description for accessibility", max: 200 },
]

export function BookingPageForm({ content }: { content: BookingPageContent }) {
  const [state, action, pending] = useActionState(updateBookingPageContent, undefined)
  const [imageUrl, setImageUrl] = useState<string | null>(content.imageUrl)
  return (
    <form action={action} className="flex flex-col gap-8">
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5">
        <h2 className="text-lg font-semibold">Booking page image</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">Recommended: a portrait image around 1200 × 1400 px. The image fills the frame and may be cropped on different screens. The default image is 1024 × 1024 px.</p>
        <ImageUpload label="Booking image" name="imageUrl" value={imageUrl} onChange={setImageUrl} aspect="aspect-[6/7]" fit="object-cover" />
      </section>
      {([ ["en", "English"], ["vi", "Tiếng Việt"], ["ko", "한국어"] ] as const).map(([locale, label]) => (
        <FieldSet key={locale} className="rounded-lg border border-border bg-card p-5">
          <FieldLegend>{label}</FieldLegend>
          <FieldGroup className="gap-4">
            {fields.map(({ key, label: fieldLabel, max, multiline }) => {
              const id = `${locale}.${key}`
              return <Field key={id} className="gap-2">
                <FieldLabel htmlFor={id}>{fieldLabel}</FieldLabel>
                {multiline ? <Textarea id={id} name={id} defaultValue={content[locale][key]} maxLength={max} required rows={3} /> : <Input id={id} name={id} defaultValue={content[locale][key]} maxLength={max} required />}
              </Field>
            })}
          </FieldGroup>
        </FieldSet>
      ))}
      {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state?.success && <p role="status" className="text-sm text-foreground">Booking page content saved.</p>}
      <Button type="submit" disabled={pending} className="self-start">{pending ? "Saving…" : "Save booking page"}</Button>
    </form>
  )
}
