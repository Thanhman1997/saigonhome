import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AffiliatePartnerDashboard } from "@/components/affiliate/affiliate-portal"
import { getAffiliatePartnerDashboardData } from "@/lib/affiliate-data"
import { getAffiliatePartnerSession } from "@/lib/affiliate-auth"

export const metadata: Metadata = { title: "Partner dashboard", robots: { index: false, follow: false } }

export default async function AffiliateDashboardPage() {
  const partner = await getAffiliatePartnerSession()
  if (!partner) redirect("/affiliate/login")
  const dashboard = await getAffiliatePartnerDashboardData(partner)
  return <AffiliatePartnerDashboard dashboard={dashboard} />
}
