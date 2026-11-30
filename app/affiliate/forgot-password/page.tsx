import type { Metadata } from "next"
import { AffiliateForgotPasswordForm } from "@/components/affiliate/affiliate-auth-forms"

export const metadata: Metadata = { title: "Reset password", robots: { index: false, follow: false } }

export default function AffiliateForgotPasswordPage() {
  return <AffiliateForgotPasswordForm />
}
