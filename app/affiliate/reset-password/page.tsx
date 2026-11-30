import type { Metadata } from "next"
import { AffiliateResetPasswordForm } from "@/components/affiliate/affiliate-auth-forms"

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } }

type Props = { searchParams: Promise<{ token?: string }> }

export default async function AffiliateResetPasswordPage({ searchParams }: Props) {
  const { token = "" } = await searchParams
  return <AffiliateResetPasswordForm token={token.slice(0, 128)} />
}
