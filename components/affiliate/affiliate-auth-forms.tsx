"use client"

import type React from "react"
import Link from "next/link"
import { useActionState } from "react"
import { useFormStatus } from "react-dom"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { loginAffiliate, requestAffiliatePasswordReset, acceptAffiliateInvitation, resetAffiliatePassword } from "@/app/actions/affiliate-partner"

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return <Button type="submit" disabled={pending} className="w-full">{pending ? "Please wait…" : label}</Button>
}

function AuthFrame({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <main className="flex min-h-[calc(100svh-4rem)] items-center justify-center px-4 py-10">
    <Card className="w-full max-w-md border-border/80 shadow-sm">
      <CardHeader className="gap-3">
        <Link href="/" className="w-fit text-xs font-medium uppercase tracking-[0.18em] text-primary">Lotus Wellness</Link>
        <div><CardTitle className="text-2xl">{title}</CardTitle><CardDescription className="mt-2 leading-relaxed">{description}</CardDescription></div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  </main>
}

export function AffiliateLoginForm() {
  const [state, action] = useActionState(loginAffiliate, undefined)
  return <AuthFrame title="Partner sign in" description="Access your own affiliate traffic, bookings, and commission history.">
    <form action={action}>
      <FieldGroup className="gap-4">
        <Field><FieldLabel htmlFor="affiliate-login-email">Email</FieldLabel><Input id="affiliate-login-email" name="email" type="email" autoComplete="username" maxLength={254} required /><FieldDescription>Use the email address from your invitation.</FieldDescription></Field>
        <Field><FieldLabel htmlFor="affiliate-login-password">Password</FieldLabel><Input id="affiliate-login-password" name="password" type="password" autoComplete="current-password" maxLength={128} required /></Field>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        <SubmitButton label="Sign in" />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <Link href="/affiliate/forgot-password" className="text-primary underline-offset-4 hover:underline">Forgot password?</Link>
          <Link href="/" className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"><ArrowLeft aria-hidden="true" className="size-3.5" />Back to site</Link>
        </div>
      </FieldGroup>
    </form>
  </AuthFrame>
}

export function AffiliateForgotPasswordForm() {
  const [state, action] = useActionState(requestAffiliatePasswordReset, undefined)
  return <AuthFrame title="Reset your password" description="Enter your partner account email. If it is active, we will send a secure reset link.">
    <form action={action}>
      <FieldGroup className="gap-4">
        <Field><FieldLabel htmlFor="affiliate-reset-email">Email</FieldLabel><Input id="affiliate-reset-email" name="email" type="email" autoComplete="email" maxLength={254} required /></Field>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p role="status" className="text-sm text-primary">{state.success}</p>}
        <SubmitButton label="Send reset link" />
        <Link href="/affiliate/login" className="text-center text-sm text-primary underline-offset-4 hover:underline">Return to sign in</Link>
      </FieldGroup>
    </form>
  </AuthFrame>
}

function PasswordSetupForm({ token, mode }: { token: string; mode: "accept" | "reset" }) {
  const actionFunction = mode === "accept" ? acceptAffiliateInvitation : resetAffiliatePassword
  const [state, action] = useActionState(actionFunction, undefined)
  return <AuthFrame title={mode === "accept" ? "Set up your partner account" : "Choose a new password"} description={mode === "accept" ? "Create a strong password to activate your Lotus Wellness affiliate account." : "Choose a new password for your affiliate account."}>
    <form action={action}>
      <FieldGroup className="gap-4">
        <input type="hidden" name="token" value={token} />
        <Field><FieldLabel htmlFor="affiliate-new-password">New password</FieldLabel><Input id="affiliate-new-password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /><FieldDescription>Use at least 12 characters.</FieldDescription></Field>
        <Field><FieldLabel htmlFor="affiliate-confirm-password">Confirm password</FieldLabel><Input id="affiliate-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></Field>
        {state?.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
        {state?.success && <p role="status" className="text-sm text-primary">{state.success}</p>}
        <SubmitButton label={mode === "accept" ? "Activate account" : "Update password"} />
        {mode === "reset" && <Link href="/affiliate/login" className="text-center text-sm text-primary underline-offset-4 hover:underline">Return to sign in</Link>}
      </FieldGroup>
    </form>
  </AuthFrame>
}

export function AffiliateAcceptInvitationForm({ token }: { token: string }) {
  return token ? <PasswordSetupForm token={token} mode="accept" /> : <AuthFrame title="Invitation unavailable" description="This invitation link is missing or expired."><Link href="/affiliate/login" className="text-sm text-primary underline-offset-4 hover:underline">Go to partner sign in</Link></AuthFrame>
}

export function AffiliateResetPasswordForm({ token }: { token: string }) {
  return token ? <PasswordSetupForm token={token} mode="reset" /> : <AuthFrame title="Reset link unavailable" description="This password reset link is missing or expired."><Link href="/affiliate/login" className="text-sm text-primary underline-offset-4 hover:underline">Go to partner sign in</Link></AuthFrame>
}
