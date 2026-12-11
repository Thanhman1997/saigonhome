import type React from "react"
import type { Metadata, Viewport } from "next"
import { cookies, headers } from "next/headers"
import "@fontsource-variable/dm-sans"
import "@fontsource-variable/cormorant-garamond"
import "@fontsource-variable/jetbrains-mono"
import "@fontsource-variable/noto-sans"
import "@fontsource-variable/playfair-display"
import "@fontsource/dm-serif-display"
import "@fontsource-variable/lora"
import "@fontsource-variable/manrope"
import "@fontsource-variable/inter"
import { SiteAnalytics } from "@/components/site-analytics"
import { GoogleAnalytics } from "@/components/google-analytics"
import { LanguageProvider } from "@/lib/i18n/language-provider"
import { getLayoutSiteData } from "@/lib/data"
import { getCanonicalSiteUrl } from "@/lib/site-url"
import { getLanguageAlternates, serializeJsonLd } from "@/lib/seo-metadata"
import { buildDesignTokenCss, DESIGN_PRESETS, FONT_OPTIONS } from "@/lib/design-tokens"
import "@fontsource-variable/noto-sans-kr"
import "@fontsource-variable/noto-serif-kr"
import "./globals.css"

const siteUrl = getCanonicalSiteUrl()

const SECTION_HEADING_SIZES: Record<string, string> = {
  inherit: "inherit",
  sm: "1.5rem",
  md: "2rem",
  lg: "3rem",
  "1.5rem": "1.5rem",
  "1.75rem": "1.75rem",
  "2rem": "2rem",
  "2.5rem": "2.5rem",
  "3rem": "3rem",
}
const SECTION_BODY_SIZES: Record<string, string> = {
  inherit: "inherit",
  sm: "0.875rem",
  md: "1rem",
  lg: "1.25rem",
  "0.875rem": "0.875rem",
  "1rem": "1rem",
  "1.125rem": "1.125rem",
  "1.25rem": "1.25rem",
  "1.5rem": "1.5rem",
}

function getSectionSize(value: string, kind: "heading" | "body") {
  const options = kind === "heading" ? SECTION_HEADING_SIZES : SECTION_BODY_SIZES
  return options[value] ?? "inherit"
}

function getSectionFont(value: string, fallback: string) {
  const font = FONT_OPTIONS.find((option) => option.key === value)
  return font ? `var(${font.cssVar})` : `var(${fallback})`
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mobile Massage in Ho Chi Minh City | Lotus Wellness",
    template: "%s | Lotus Wellness",
  },
  description:
    "Book professional in-room massage in Ho Chi Minh City. Lotus Wellness brings experienced therapists to hotels, apartments, and homes with clear pricing and convenient online booking.",
  keywords: [
    "mobile massage Ho Chi Minh City",
    "hotel massage Saigon",
    "massage booking Vietnam",
    "in-room massage HCMC",
    "home massage Ho Chi Minh City",
    "massage tận nơi TP.HCM",
    "massage tại nhà TPHCM",
    "massage khách sạn Sài Gòn",
    "호치민 출장 마사지",
    "호치민 호텔 마사지",
    "Lotus Wellness",
  ],
  alternates: getLanguageAlternates("/", "en"),
  icons: { apple: "/apple-icon.png", icon: "/icon.svg" },
  openGraph: {
    title: "Mobile Massage in Ho Chi Minh City | Lotus Wellness",
    description: "Professional in-room massage delivered to hotels, apartments, and homes across Ho Chi Minh City.",
    url: siteUrl,
    siteName: "Lotus Wellness",
    type: "website",
    locale: "en_US",
    images: [{ url: "/images/spa-hero.png", width: 1024, height: 1024, alt: "Professional mobile massage in Ho Chi Minh City by Lotus Wellness" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Mobile Massage in Ho Chi Minh City | Lotus Wellness",
    description: "Professional in-room massage delivered across Ho Chi Minh City.",
    images: ["/images/spa-hero.png"],
  },
  ...(process.env.VERCEL_ENV === "preview" ? { robots: { index: false, follow: false, googleBot: { index: false, follow: false } } } : {}),
  generator: "v0.app",
}

export async function generateViewport(): Promise<Viewport> {
  const { designSettings } = await getLayoutSiteData()
  const activeDesign = designSettings?.presetKey === "lotus-premium" ? DESIGN_PRESETS[0].values : (designSettings ?? DESIGN_PRESETS[0].values)
  return { themeColor: activeDesign.colorBackground, width: "device-width", initialScale: 1, userScalable: true }
}

// Locale and design tokens come from the database, so this root layout must
// render at runtime instead of trying to connect during static generation.
export const dynamic = "force-dynamic"

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [requestHeaders, cookieStore] = await Promise.all([headers(), cookies()])
  const routeLocale = requestHeaders.get("x-lotus-locale")
  const savedLocale = cookieStore.get("lotus-wellness-locale")?.value
  const { defaultLocale: databaseLocale, designSettings, sectionStyles, contactInfo } = await getLayoutSiteData()
  const sessionLocale = savedLocale === "en" || savedLocale === "vi" || savedLocale === "ko" ? savedLocale : databaseLocale
  const defaultLocale = routeLocale === "vi" || routeLocale === "ko" ? routeLocale : routeLocale === "session" ? sessionLocale : "en"
  // Keep the public Lotus experience aligned with the approved reference preset.
  // Legacy database rows may contain the previous muted palette and make the page appear broken.
  const activeDesign = designSettings?.presetKey === "lotus-premium" ? DESIGN_PRESETS[0].values : (designSettings ?? DESIGN_PRESETS[0].values)
  const designTokenCss = buildDesignTokenCss(activeDesign)
  const sectionStyleCss = sectionStyles.map((style) => {
    if (!/^[a-z-]+$/.test(style.sectionKey)) return ""
    const titleColor = style.titleColor && /^#[0-9a-fA-F]{6}$/.test(style.titleColor) ? style.titleColor : "inherit"
    const bodyColor = style.bodyColor && /^#[0-9a-fA-F]{6}$/.test(style.bodyColor) ? style.bodyColor : "inherit"
    const titleSize = getSectionSize(style.titleSize, "heading")
    const bodySize = getSectionSize(style.bodySize, "body")
    const titleAlign = ["left", "center", "right"].includes(style.titleAlign) ? style.titleAlign : "inherit"
    const bodyAlign = ["left", "center", "right"].includes(style.bodyAlign) ? style.bodyAlign : "inherit"
    const titleFont = getSectionFont(style.titleFont, "--font-serif")
    const bodyFont = getSectionFont(style.bodyFont, "--font-sans")
    return `#${style.sectionKey} h1,#${style.sectionKey} h2,#${style.sectionKey} h3{color:${titleColor};font-size:${titleSize};font-family:${titleFont};text-align:${titleAlign}}#${style.sectionKey} p{color:${bodyColor};font-size:${bodySize};font-family:${bodyFont};text-align:${bodyAlign}}`
  }).join("")

  return (
    <html lang={defaultLocale} data-scroll-behavior="smooth" className="bg-background" suppressHydrationWarning>
      <body
        className="font-sans antialiased"
      >
        <style id="design-tokens" dangerouslySetInnerHTML={{ __html: designTokenCss }} />
        <style id="section-styles" dangerouslySetInnerHTML={{ __html: sectionStyleCss }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd([
          { "@context": "https://schema.org", "@type": "WebSite", name: "Lotus Wellness", url: siteUrl, inLanguage: ["en", "vi", "ko"] },
          {
          "@context": "https://schema.org",
          "@type": "HealthAndBeautyBusiness",
          name: "Lotus Wellness",
          url: siteUrl,
          image: `${siteUrl}/images/spa-hero.png`,
          ...(contactInfo?.phone ? { telephone: contactInfo.phone } : {}),
          ...(contactInfo?.addressEn ? { address: { "@type": "PostalAddress", streetAddress: contactInfo.addressEn, addressCountry: "VN" } } : {}),
          description: "Professional mobile massage delivered to hotels, apartments, and homes in Ho Chi Minh City.",
          inLanguage: ["en", "vi", "ko"],
          areaServed: { "@type": "City", name: "Ho Chi Minh City" },
          priceRange: "$$",
          }
        ]) }} />
        <LanguageProvider defaultLocale={defaultLocale}>{children}</LanguageProvider>
        <SiteAnalytics />
        <GoogleAnalytics />
      </body>
    </html>
  )
}
