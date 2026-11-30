import type { Metadata } from "next"
import { AffiliateManagement } from "@/components/admin/affiliate-management"
import { getAffiliateAdminSnapshot } from "@/app/actions/affiliate-admin"

export const metadata: Metadata = { title: "Affiliate management", robots: { index: false, follow: false } }

export default async function AffiliateManagementPage() {
  const snapshot = await getAffiliateAdminSnapshot()
  return <AffiliateManagement snapshot={snapshot} />
}
