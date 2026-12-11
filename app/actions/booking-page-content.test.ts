import { beforeEach, describe, expect, it, vi } from "vitest"
import { updateBookingPageContent } from "./booking-page-content"
import { defaultBookingContent, isBookingImageUrl, parseBookingPageContent } from "@/lib/booking-page-content"

const mocks = vi.hoisted(() => ({ assertAdmin: vi.fn(), save: vi.fn(), remove: vi.fn(), revalidate: vi.fn() }))
vi.mock("@/lib/admin-auth", () => ({ assertAdmin: mocks.assertAdmin }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }))
vi.mock("@/lib/db", () => ({ db: { transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
  insert: () => ({ values: (values: unknown) => ({ onConflictDoUpdate: () => mocks.save(values) }) }),
  delete: () => ({ where: () => mocks.remove() }),
}) } }))

function formData() {
  const form = new FormData()
  for (const locale of ["en", "vi", "ko"] as const) {
    for (const [field, value] of Object.entries(defaultBookingContent[locale])) form.set(`${locale}.${field}`, value)
  }
  form.set("imageUrl", defaultBookingContent.imageUrl)
  return form
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.assertAdmin.mockResolvedValue(undefined)
  mocks.save.mockResolvedValue(undefined)
  mocks.remove.mockResolvedValue(undefined)
})

describe("booking page content", () => {
  it("rejects an unauthorized mutation before writing", async () => {
    mocks.assertAdmin.mockRejectedValueOnce(new Error("Unauthorized"))
    await expect(updateBookingPageContent(undefined, formData())).rejects.toThrow("Unauthorized")
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it("validates every language and the image URL", async () => {
    const form = formData()
    form.set("ko.title", " ")
    await expect(updateBookingPageContent(undefined, form)).resolves.toHaveProperty("error")
    form.set("ko.title", defaultBookingContent.ko.title)
    form.set("imageUrl", "https://evil.example/image.png")
    await expect(updateBookingPageContent(undefined, form)).resolves.toHaveProperty("error")
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it("saves all languages and refreshes localized pages for an admin", async () => {
    const form = formData()
    form.set("vi.title", "Tiêu đề mới")
    await expect(updateBookingPageContent(undefined, form)).resolves.toEqual({ success: true })
    const values = mocks.save.mock.calls[0][0]
    const parsed = parseBookingPageContent(values)
    expect(parsed.vi.title).toBe("Tiêu đề mới")
    expect(parsed.ko.title).toBe(defaultBookingContent.ko.title)
    expect(parsed.imageUrl).toBe(defaultBookingContent.imageUrl)
    expect(mocks.revalidate).toHaveBeenCalledWith("/vi/booking")
  })

  it("falls back safely for malformed content and image paths", () => {
    expect(parseBookingPageContent({ valueEn: "bad", valueVi: "{}", valueKo: "{}" })).toEqual(defaultBookingContent)
    expect(isBookingImageUrl("/api/image?id=not-an-id")).toBe(false)
    expect(isBookingImageUrl("//evil.example/image.png")).toBe(false)
  })
})
