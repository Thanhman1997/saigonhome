import type { Metadata } from "next"
import { AffiliateAcceptInvitationForm } from "@/components/affiliate/affiliate-auth-forms"

export const metadata: Metadata = { title: "Accept invitation", robots: { index: false, follow: false } }

type Props = { searchParams: Promise<{ token?: string }> }

export default async function AffiliateAcceptPage({ searchParams }: Props) {
  const { token = "" } = await searchParams
  return <AffiliateAcceptInvitationForm token={token.slice(0, 128)} />
}
