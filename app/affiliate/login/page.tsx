import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { AffiliateLoginForm } from "@/components/affiliate/affiliate-auth-forms"
import { getAffiliatePartnerSession } from "@/lib/affiliate-auth"

export const metadata: Metadata = { title: "Partner sign in", robots: { index: false, follow: false } }

export default async function AffiliateLoginPage() {
  const partner = await getAffiliatePartnerSession()
  if (partner) redirect("/affiliate/dashboard")
  return <AffiliateLoginForm />
}
