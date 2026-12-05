import { redirect } from "next/navigation"
import { getAffiliatePartnerSession } from "@/lib/affiliate-auth"

export default async function AffiliateIndexPage() {
  const partner = await getAffiliatePartnerSession()
  redirect(partner ? "/affiliate/dashboard" : "/affiliate/login")
}
