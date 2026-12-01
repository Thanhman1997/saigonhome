import { ImageResponse } from "next/og"
import { notFound } from "next/navigation"
import { isLocale } from "@/lib/i18n/routes"

export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const socialCopy = {
  en: { title: "Wellness massage,\ndelivered to your door.", subtitle: "Professional mobile massage in Ho Chi Minh City" },
  vi: { title: "Massage chuyên nghiệp\ntận nơi tại TP.HCM.", subtitle: "Tại nhà, căn hộ và khách sạn cùng Lotus Wellness" },
  ko: { title: "전문 웰니스 마사지,\n머무는 곳으로.", subtitle: "호치민 호텔·아파트·자택 방문 서비스" },
} as const

export default async function OpenGraphImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const text = socialCopy[locale]

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "72px 84px", backgroundColor: "#f5f6f3", color: "#1f2923", fontFamily: "Arial, sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ width: 12, height: 48, backgroundColor: "#d96b8a" }} />
        <span style={{ fontSize: 25, fontWeight: 700, letterSpacing: 5 }}>LOTUS WELLNESS</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 22, maxWidth: 980 }}>
        <div style={{ whiteSpace: "pre-line", fontFamily: "Georgia, serif", fontSize: 68, lineHeight: 1.14, fontWeight: 500 }}>{text.title}</div>
        <div style={{ fontSize: 27, lineHeight: 1.4, color: "#526159" }}>{text.subtitle}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #cbd2cc", paddingTop: 22, fontSize: 18, letterSpacing: 2, color: "#526159" }}>
        <span>HO CHI MINH CITY · VIETNAM</span>
        <span>LOTUSWELLNESS.APP</span>
      </div>
    </div>,
    size,
  )
}
