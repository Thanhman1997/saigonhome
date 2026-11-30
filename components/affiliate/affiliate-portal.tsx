"use client"

import { useActionState, useMemo, useState } from "react"
import { useFormStatus } from "react-dom"
import { ArrowRight, Check, Copy, ExternalLink, Link2, LogOut, ShieldCheck, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { createPartnerAffiliateLink, logoutAffiliate, updateAffiliatePartnerProfile, updateAffiliatePayoutDetails } from "@/app/actions/affiliate-partner"
import type { getAffiliatePartnerDashboardData } from "@/lib/affiliate-data"

type Dashboard = Awaited<ReturnType<typeof getAffiliatePartnerDashboardData>>
type PartnerActionState = { success?: string; error?: string }

function money(value: number | null) {
  if (value === null) return "Not shared"
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value)
}

function dateText(value: Date | string | null | undefined) {
  if (!value) return "—"
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+07:00`) : new Date(value)
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(date)
}

function commissionStatusLabel(status: string | null) {
  if (!status) return "Pending"
  const labels: Record<string, string> = { pending: "Pending", approved: "Approved", paid: "Paid", rejected: "Rejected", cancelled: "Cancelled" }
  return labels[status] ?? status
}

function StatusBadge({ status }: { status: string | null }) {
  const value = status ?? "pending"
  const variant = value === "approved" || value === "paid" ? "secondary" : value === "rejected" || value === "cancelled" ? "destructive" : "outline"
  return <Badge variant={variant}>{commissionStatusLabel(value)}</Badge>
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus()
  return <Button type="submit" disabled={pending}>{pending ? "Saving…" : label}</Button>
}

function ActionFeedback({ state }: { state?: PartnerActionState }) {
  if (state?.error) return <p role="alert" className="text-sm text-destructive">{state.error}</p>
  if (state?.success) return <p role="status" className="text-sm text-primary">{state.success}</p>
  return null
}

function PortalMetric({ title, value, helper, icon: Icon }: { title: string; value: string; helper: string; icon: typeof Wallet }) {
  return <Card>
    <CardHeader className="flex-row items-start justify-between gap-3 pb-2"><div><CardDescription>{title}</CardDescription><CardTitle className="mt-2 text-2xl tabular-nums">{value}</CardTitle></div><span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" /></span></CardHeader>
    <CardContent><p className="text-xs leading-relaxed text-muted-foreground">{helper}</p></CardContent>
  </Card>
}

function PartnerLinks({ dashboard }: { dashboard: Dashboard }) {
  const [state, action] = useActionState(createPartnerAffiliateLink, undefined)
  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); toast.success("Link copied.") }
    catch { toast.error("Could not copy the link. Please select and copy it manually.") }
  }
  return <div className="flex flex-col gap-5">
    <Card>
      <CardHeader><CardTitle>Your referral links</CardTitle><CardDescription>Share these links with clients. Attribution is kept during navigation and booking for up to {dashboard.settings.attributionDays} days.</CardDescription></CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table><TableHeader><TableRow><TableHead>Campaign</TableHead><TableHead>Traffic</TableHead><TableHead>Link</TableHead><TableHead>Action</TableHead></TableRow></TableHeader><TableBody>
            {dashboard.links.map((link) => <TableRow key={link.id}>
              <TableCell className="min-w-40"><p className="font-medium">{link.campaignName}</p><p className="text-xs text-muted-foreground">{link.isPrimary ? "Primary link" : "Campaign link"}{link.active ? " · Active" : " · Paused"}</p></TableCell>
              <TableCell className="min-w-24 tabular-nums">{link.clickCount} clicks</TableCell>
              <TableCell className="min-w-52"><a href={link.url} target="_blank" rel="noreferrer" className="inline-flex max-w-64 items-center gap-1 truncate text-xs text-primary underline-offset-4 hover:underline"><span className="truncate">{link.url}</span><ExternalLink aria-hidden="true" className="size-3.5" /></a></TableCell>
              <TableCell><Button type="button" variant="outline" size="sm" onClick={() => void copy(link.url)}><Copy data-icon="inline-start" />Copy</Button></TableCell>
            </TableRow>)}
            {dashboard.links.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Your referral link is being prepared. Contact Lotus Wellness if you need help.</TableCell></TableRow>}
          </TableBody></Table>
        </div>
        <div className="rounded-lg border border-border bg-muted/30 p-4"><div className="flex items-start gap-3"><Link2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" /><div><p className="text-sm font-medium">How to use your links</p><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Share a link in your content or messages. When a visitor books within the attribution window, the referral is recorded with the booking. You will only see booking details needed to track your commission.</p></div></div></div>
      </CardContent>
    </Card>
    {dashboard.settings.partnerLinkCreationEnabled && <Card>
      <CardHeader><CardTitle>Create a campaign link</CardTitle><CardDescription>Choose a local Lotus Wellness page and a campaign name for easier reporting.</CardDescription></CardHeader>
      <CardContent><form action={action}><FieldGroup className="gap-4"><div className="grid gap-4 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="partner-campaign-name">Campaign name</FieldLabel><Input id="partner-campaign-name" name="campaignName" maxLength={120} required /></Field>
        <Field><FieldLabel htmlFor="partner-campaign-path">Landing path</FieldLabel><Input id="partner-campaign-path" name="targetPath" defaultValue="/" maxLength={500} required /></Field>
      </div><ActionFeedback state={state} /><div className="flex justify-end"><SubmitButton label="Create link" /></div></FieldGroup></form></CardContent>
    </Card>}
  </div>
}

function CommissionHistory({ dashboard }: { dashboard: Dashboard }) {
  const [status, setStatus] = useState("all")
  const [month, setMonth] = useState("all")
  const commissions = useMemo(() => dashboard.bookings.filter((booking) => {
    const statusMatches = status === "all" || (booking.commissionStatus ?? "pending") === status
    const monthMatches = month === "all" || String(booking.createdAt).slice(0, 7) === month
    return statusMatches && monthMatches
  }), [dashboard.bookings, status, month])
  const months = [...new Set(dashboard.bookings.map((booking) => String(booking.createdAt).slice(0, 7)))].sort().reverse()
  return <Card>
    <CardHeader><CardTitle>Commission history</CardTitle><CardDescription>Commission becomes approved only after service completion and confirmed payment.</CardDescription></CardHeader>
    <CardContent className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="partner-commission-status">Filter by status</label>
        <select id="partner-commission-status" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="paid">Paid</option><option value="cancelled">Cancelled</option><option value="rejected">Rejected</option></select>
        <label className="sr-only" htmlFor="partner-commission-month">Filter by month</label>
        <select id="partner-commission-month" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={month} onChange={(event) => setMonth(event.target.value)}><option value="all">All months</option>{months.map((value) => <option key={value} value={value}>{value}</option>)}</select>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border"><Table><TableHeader><TableRow><TableHead>Booking</TableHead><TableHead>Booking value</TableHead><TableHead>Rate</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead><TableHead>Paid</TableHead></TableRow></TableHeader><TableBody>
        {commissions.map((commission) => <TableRow key={commission.reference}><TableCell className="min-w-32"><p className="font-medium">{commission.reference}</p><p className="text-xs text-muted-foreground">{dateText(commission.createdAt)}</p></TableCell><TableCell className="min-w-32">{money(commission.bookingValueVnd)}</TableCell><TableCell>{commission.commissionRate}%</TableCell><TableCell className="font-medium tabular-nums">{money(commission.commissionAmountVnd)}</TableCell><TableCell><StatusBadge status={commission.commissionStatus} /></TableCell><TableCell>{dateText(commission.paidAt)}</TableCell></TableRow>)}
        {commissions.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No commissions match those filters.</TableCell></TableRow>}
      </TableBody></Table></div>
      <p className="text-xs leading-relaxed text-muted-foreground">Booking values are {dashboard.settings.partnerBookingValueVisible ? "visible because the program administrator enabled them" : "hidden by the program administrator"}. Your account cannot change this setting.</p>
    </CardContent>
  </Card>
}

function BookingHistory({ dashboard }: { dashboard: Dashboard }) {
  const rows = dashboard.bookings
  return <Card>
    <CardHeader><CardTitle>Referred bookings</CardTitle><CardDescription>Customer contact details are never shown in the partner portal.</CardDescription></CardHeader>
    <CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Booking reference</TableHead><TableHead>Date</TableHead><TableHead>Service</TableHead><TableHead>Status</TableHead><TableHead>Value</TableHead><TableHead>Commission</TableHead></TableRow></TableHeader><TableBody>
      {rows.map((booking) => <TableRow key={booking.reference}><TableCell className="font-mono text-sm">{booking.reference}</TableCell><TableCell>{dateText(booking.bookingDate)}</TableCell><TableCell>{booking.serviceName}</TableCell><TableCell><span className="capitalize">{booking.bookingStatus}</span></TableCell><TableCell>{money(booking.bookingValueVnd)}</TableCell><TableCell><div className="flex min-w-32 flex-col items-start gap-1"><span className="font-medium tabular-nums">{money(booking.commissionAmountVnd)}</span><StatusBadge status={booking.commissionStatus} /></div></TableCell></TableRow>)}
      {rows.length === 0 && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">Referred bookings will appear here once customers book through your links.</TableCell></TableRow>}
    </TableBody></Table></CardContent>
  </Card>
}

function PartnerAccount({ dashboard }: { dashboard: Dashboard }) {
  const [profileState, profileAction] = useActionState(updateAffiliatePartnerProfile, undefined)
  const [payoutState, payoutAction] = useActionState(updateAffiliatePayoutDetails, undefined)
  return <div className="grid gap-5 xl:grid-cols-2">
    <Card>
      <CardHeader><CardTitle>Partner profile</CardTitle><CardDescription>Your login email is managed by Lotus Wellness. Update your contact name, phone, or channel below.</CardDescription></CardHeader>
      <CardContent><form action={profileAction}><FieldGroup className="gap-4">
        <Field><FieldLabel htmlFor="partner-profile-email">Login email</FieldLabel><Input id="partner-profile-email" type="email" value={dashboard.partner.email} readOnly aria-readonly="true" /></Field>
        <Field><FieldLabel htmlFor="partner-profile-name">Name</FieldLabel><Input id="partner-profile-name" name="name" defaultValue={dashboard.partner.name} maxLength={120} required /></Field>
        <Field><FieldLabel htmlFor="partner-profile-phone">Phone</FieldLabel><Input id="partner-profile-phone" name="phone" type="tel" defaultValue={dashboard.partner.phone} maxLength={40} /></Field>
        <Field><FieldLabel htmlFor="partner-profile-channel">Website or social channel</FieldLabel><Input id="partner-profile-channel" name="channel" defaultValue={dashboard.partner.channel} maxLength={160} /></Field>
        <ActionFeedback state={profileState} /><div className="flex justify-end"><SubmitButton label="Save profile" /></div>
      </FieldGroup></form></CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle>Payout details</CardTitle><CardDescription>These details are encrypted at rest and only available to your account and authorized administrators.</CardDescription></CardHeader>
      <CardContent><form action={payoutAction}><FieldGroup className="gap-4">
        <Field><FieldLabel htmlFor="partner-payout-recipient">Account holder name</FieldLabel><Input id="partner-payout-recipient" name="recipientName" defaultValue={dashboard.payoutDetails.recipientName} maxLength={120} required /></Field>
        <Field><FieldLabel htmlFor="partner-payout-bank">Bank</FieldLabel><Input id="partner-payout-bank" name="bankName" defaultValue={dashboard.payoutDetails.bankName} maxLength={120} /></Field>
        <Field><FieldLabel htmlFor="partner-payout-account">Account number</FieldLabel><Input id="partner-payout-account" name="accountNumber" defaultValue={dashboard.payoutDetails.accountNumber} maxLength={80} autoComplete="off" required /><FieldDescription>Only use this field for the account where you want to receive commissions.</FieldDescription></Field>
        <Field><FieldLabel htmlFor="partner-payout-method">Preferred payment method</FieldLabel><Input id="partner-payout-method" name="paymentMethod" defaultValue={dashboard.payoutDetails.paymentMethod} maxLength={60} placeholder="Bank transfer" /></Field>
        <ActionFeedback state={payoutState} /><div className="flex justify-end"><SubmitButton label="Save payout details" /></div>
      </FieldGroup></form></CardContent>
    </Card>
  </div>
}

function PayoutHistory({ dashboard }: { dashboard: Dashboard }) {
  return <Card>
    <CardHeader><CardTitle>Payments received</CardTitle><CardDescription>Payouts recorded by the Lotus Wellness admin.</CardDescription></CardHeader>
    <CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Paid on</TableHead><TableHead>Amount</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead></TableRow></TableHeader><TableBody>
      {dashboard.payouts.map((payout) => <TableRow key={payout.id}><TableCell>{dateText(payout.paidAt)}</TableCell><TableCell className="font-medium tabular-nums">{money(payout.amountVnd)}</TableCell><TableCell>{payout.paymentMethod}</TableCell><TableCell>{payout.transactionReference || "—"}</TableCell></TableRow>)}
      {dashboard.payouts.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">No payouts recorded yet.</TableCell></TableRow>}
    </TableBody></Table></CardContent>
  </Card>
}

export function AffiliatePartnerDashboard({ dashboard }: { dashboard: Dashboard }) {
  const totals = dashboard.totals
  return <main className="mx-auto flex min-h-svh w-full max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
      <div><p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">Lotus Wellness · Affiliate partner</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">Welcome, {dashboard.partner.name}</h1><p className="mt-1 text-sm text-muted-foreground">{dashboard.partner.email} · {dashboard.partner.commissionRate}% commission rate</p></div>
      <form action={logoutAffiliate}><Button type="submit" variant="outline"><LogOut data-icon="inline-start" />Sign out</Button></form>
    </header>
    <Tabs defaultValue="overview" className="flex flex-col gap-5">
      <TabsList className="w-full justify-start overflow-x-auto sm:w-fit"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="links">My links</TabsTrigger><TabsTrigger value="bookings">Bookings</TabsTrigger><TabsTrigger value="commissions">Commissions</TabsTrigger><TabsTrigger value="account">Profile & payout</TabsTrigger></TabsList>
      <TabsContent value="overview" className="flex flex-col gap-5">
        <section aria-label="Affiliate account metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <PortalMetric title="Tracked visits" value={totals.totalClicks.toLocaleString("vi-VN")} helper={`${totals.uniqueVisitors.toLocaleString("vi-VN")} unique visitor estimates`} icon={Link2} />
          <PortalMetric title="Referred bookings" value={totals.totalReferrals.toLocaleString("vi-VN")} helper={`${totals.pendingBookings} pending · ${totals.confirmedBookings} confirmed · ${totals.completedBookings} completed`} icon={ArrowRight} />
          <PortalMetric title="Commission total" value={money(totals.totalCommissionVnd)} helper={`${money(totals.pendingCommissionVnd)} pending review`} icon={Wallet} />
          <PortalMetric title="Ready to receive" value={money(totals.approvedCommissionVnd)} helper={`${money(totals.paidCommissionVnd)} paid to date`} icon={Check} />
        </section>
        <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
          <Card><CardHeader><CardTitle>Latest referred bookings</CardTitle><CardDescription>Booking references and service status only; no customer contact information.</CardDescription></CardHeader><CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Service</TableHead><TableHead>Status</TableHead><TableHead>Commission</TableHead></TableRow></TableHeader><TableBody>
            {dashboard.bookings.slice(0, 6).map((booking) => <TableRow key={booking.reference}><TableCell className="font-mono">{booking.reference}</TableCell><TableCell>{booking.serviceName}</TableCell><TableCell><span className="capitalize">{booking.bookingStatus}</span></TableCell><TableCell><div className="flex flex-col items-start gap-1"><span className="tabular-nums">{money(booking.commissionAmountVnd)}</span><StatusBadge status={booking.commissionStatus} /></div></TableCell></TableRow>)}
            {dashboard.bookings.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">No referred bookings yet.</TableCell></TableRow>}
          </TableBody></Table></CardContent></Card>
          <Card><CardHeader><CardTitle>Commission status</CardTitle><CardDescription>Your commission is based on the partner rate saved when each booking was attributed.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-md bg-muted/50 p-3"><span className="text-sm">Pending eligibility</span><span className="font-medium tabular-nums">{money(totals.pendingCommissionVnd)}</span></div>
            <div className="flex items-center justify-between rounded-md bg-muted/50 p-3"><span className="text-sm">Approved for payout</span><span className="font-medium tabular-nums">{money(totals.approvedCommissionVnd)}</span></div>
            <div className="flex items-center justify-between rounded-md bg-muted/50 p-3"><span className="text-sm">Paid</span><span className="font-medium tabular-nums">{money(totals.paidCommissionVnd)}</span></div>
            <div className="flex items-start gap-2 rounded-md border border-border p-3 text-xs leading-relaxed text-muted-foreground"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" /><p>Commissions are confirmed only after the service is completed and payment is recorded. Cancelled or refunded bookings follow the program policy.</p></div>
          </CardContent></Card>
        </div>
        <PayoutHistory dashboard={dashboard} />
      </TabsContent>
      <TabsContent value="links"><PartnerLinks dashboard={dashboard} /></TabsContent>
      <TabsContent value="bookings"><BookingHistory dashboard={dashboard} /></TabsContent>
      <TabsContent value="commissions" className="flex flex-col gap-5"><CommissionHistory dashboard={dashboard} /><PayoutHistory dashboard={dashboard} /></TabsContent>
      <TabsContent value="account"><PartnerAccount dashboard={dashboard} /></TabsContent>
    </Tabs>
  </main>
}
