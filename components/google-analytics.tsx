"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import { GA4_CONFIG_VERIFIED, GA_MEASUREMENT_ID, getAnalyticsPath, readAnalyticsConsent, safeReferrer, saveAnalyticsConsent } from "@/lib/google-analytics"

const copy = {
  en: { title: "Analytics cookies", text: "With your permission, we use Google Analytics to understand visits and booking interactions. You can change your choice at any time.", accept: "Accept analytics", reject: "Reject analytics", settings: "Cookie settings", privacy: "Privacy policy" },
  vi: { title: "Cookie phân tích", text: "Nếu bạn đồng ý, chúng tôi sử dụng Google Analytics để hiểu lượt truy cập và tương tác đặt lịch. Bạn có thể thay đổi lựa chọn bất cứ lúc nào.", accept: "Đồng ý phân tích", reject: "Từ chối phân tích", settings: "Cài đặt cookie", privacy: "Chính sách quyền riêng tư" },
  ko: { title: "분석 쿠키", text: "동의하시면 Google Analytics를 사용하여 방문 및 예약 상호작용을 파악합니다. 언제든지 선택을 변경할 수 있습니다.", accept: "분석 허용", reject: "분석 거부", settings: "쿠키 설정", privacy: "개인정보 처리방침" },
} as const

function subscribe(callback: () => void) {
  window.addEventListener("lotus-analytics-consent", callback)
  window.addEventListener("focus", callback)
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("lotus-analytics-consent")
  channel?.addEventListener("message", callback)
  return () => {
    window.removeEventListener("lotus-analytics-consent", callback)
    window.removeEventListener("focus", callback)
    channel?.close()
  }
}

function serverConsent() { return null }

export function GoogleAnalytics() {
  const pathname = usePathname()
  const consent = useSyncExternalStore(subscribe, readAnalyticsConsent, serverConsent)
  const previousPath = useRef<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const locale = /^\/(vi|ko)(?:\/|$)/.exec(pathname)?.[1] as "vi" | "ko" | undefined
  const text = copy[locale ?? "en"]

  useEffect(() => {
    const path = getAnalyticsPath(pathname)
    const enabled = GA4_CONFIG_VERIFIED && consent === "accepted" && Boolean(path)
    window["ga-disable-G-QF78H6C001"] = !enabled
    if (!enabled || !path) {
      previousPath.current = null
      return
    }
    if (previousPath.current === pathname) return

    const pageLocation = `${window.location.origin}${path}`
    const pageReferrer = previousPath.current
      ? `${window.location.origin}${getAnalyticsPath(previousPath.current) ?? "/"}`
      : safeReferrer(document.referrer)
    previousPath.current = pathname

    if (!window.gtag) {
      window.dataLayer = window.dataLayer || []
      // eslint-disable-next-line prefer-rest-params -- gtag expects an arguments object in the data layer.
      window.gtag = function () { window.dataLayer?.push(arguments) }
      window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" })
      window.gtag("js", new Date())
      window.gtag("config", GA_MEASUREMENT_ID, {
        send_page_view: false,
        page_location: pageLocation,
        page_referrer: pageReferrer,
        page_title: "Lotus Wellness",
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      })
      const script = document.createElement("script")
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`
      document.head.appendChild(script)
    } else {
      window.gtag("consent", "update", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" })
      window.gtag("config", GA_MEASUREMENT_ID, {
        send_page_view: false,
        page_location: pageLocation,
        page_referrer: pageReferrer,
        page_title: "Lotus Wellness",
      })
    }

    window.gtag("event", "page_view", {
      send_to: GA_MEASUREMENT_ID,
      page_location: pageLocation,
      page_referrer: pageReferrer,
      page_title: "Lotus Wellness",
    })
  }, [pathname, consent])

  function choose(value: "accepted" | "rejected") {
    saveAnalyticsConsent(value)
    setSettingsOpen(false)
  }

  if (!getAnalyticsPath(pathname)) return null

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 sm:left-auto sm:w-96">
      {consent === null || settingsOpen ? (
        <section aria-label={text.title} className="rounded-lg border border-border bg-background p-5 text-foreground shadow-lg">
          <h2 className="font-sans text-base font-semibold">{text.title}</h2>
          <p className="mt-2 text-sm leading-relaxed">{text.text}</p>
          <a className="mt-2 inline-block text-sm underline underline-offset-4" href={`${locale ? `/${locale}` : ""}/privacy`}>{text.privacy}</a>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => choose("accepted")} className="rounded border border-foreground bg-foreground px-4 py-2 text-sm font-medium text-background">{text.accept}</button>
            <button type="button" onClick={() => choose("rejected")} className="rounded border border-foreground bg-background px-4 py-2 text-sm font-medium text-foreground">{text.reject}</button>
          </div>
        </section>
      ) : (
        <div className="flex justify-end"><button type="button" onClick={() => setSettingsOpen(true)} className="rounded border border-border bg-background px-3 py-2 text-sm text-foreground shadow-sm">{text.settings}</button></div>
      )}
    </div>
  )
}
