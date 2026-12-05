import type React from "react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: { default: "Affiliate Partner Portal", template: "%s | Lotus Wellness Affiliates" },
  robots: { index: false, follow: false },
  referrer: "same-origin",
}

export default function AffiliateLayout({ children }: { children: React.ReactNode }) {
  return <div lang="en" translate="no" className="notranslate min-h-svh bg-muted/20 font-sans">{children}</div>
}
