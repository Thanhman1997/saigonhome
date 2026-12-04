"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import { GA_MEASUREMENT_ID, getAnalyticsPath, safeReferrer } from "@/lib/google-analytics"

export function GoogleAnalytics() {
  const pathname = usePathname()
  const previousPath = useRef<string | null>(null)

  useEffect(() => {
    const path = getAnalyticsPath(pathname)
    window["ga-disable-G-QF78H6C001"] = !path
    if (!path) {
      previousPath.current = null
      return
    }
    if (previousPath.current === path) return

    const pageLocation = `${window.location.origin}${path}`
    const pageReferrer = previousPath.current
      ? `${window.location.origin}${previousPath.current}`
      : safeReferrer(document.referrer)
    previousPath.current = path

    if (!window.gtag) {
      window.dataLayer = window.dataLayer || []
      // eslint-disable-next-line prefer-rest-params -- gtag expects an arguments object in the data layer.
      window.gtag = function () { window.dataLayer?.push(arguments) }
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
  }, [pathname])

  return null
}
