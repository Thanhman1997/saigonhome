"use client"

import type React from "react"
import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowDownToLine, ArrowUpRight, BarChart3, Check, ChevronLeft, ChevronRight, Copy, MousePointerClick, Pencil, Plus, Send, Settings2, Users, Wallet } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  createAffiliateLink,
  createAffiliatePartner,
  getAffiliateAdminSnapshot,
  getAffiliatePayoutDetails,
  payAffiliateCommissions,
  resendAffiliateInvite,
  setAffiliateLinkActive,
  updateAffiliatePartner,
  updateAffiliateSettings,
} from "@/app/actions/affiliate-admin"

type Snapshot = Awaited<ReturnType<typeof getAffiliateAdminSnapshot>>
type Partner = Snapshot["partners"][number]
type ActionResult = { ok: boolean; message: string }

function money(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value)
}

function shortDate(value: Date | string | null | undefined) {
  if (!value) return "—"
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+07:00`) : new Date(value)
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" }).format(date)
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    pending_invite: "Invite pending", active: "Active", suspended: "Suspended", disabled: "Disabled",
    pending: "Pending", approved: "Approved", paid: "Paid", rejected: "Rejected", cancelled: "Cancelled",
  }
  return labels[status] ?? status
}

function StatusBadge({ status }: { status: string }) {
  const variant = status === "active" || status === "approved" || status === "paid" ? "secondary" : status === "suspended" || status === "disabled" || status === "rejected" || status === "cancelled" ? "destructive" : "outline"
  return <Badge variant={variant}>{statusLabel(status)}</Badge>
}

function MetricCard({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Users }) {
  return <Card className="min-w-0">
    <CardHeader className="flex-row items-start justify-between gap-3 pb-2">
      <div className="min-w-0"><CardDescription>{label}</CardDescription><CardTitle className="mt-2 text-2xl tabular-nums">{value}</CardTitle></div>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon aria-hidden="true" /></span>
    </CardHeader>
    <CardContent><p className="text-xs leading-relaxed text-muted-foreground">{detail}</p></CardContent>
  </Card>
}

function FieldControl({ label, htmlFor, children, description }: { label: string; htmlFor: string; children: React.ReactNode; description?: string }) {
  return <Field>
    <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
    {children}
    {description && <FieldDescription>{description}</FieldDescription>}
  </Field>
}

function useAffiliateActionNotice() {
  const [isPending, setIsPending] = useState(false)
  const router = useRouter()
  async function execute(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    setIsPending(true)
    try {
      const result = await action()
      if (result.ok) {
        toast.success(result.message)
        onSuccess?.()
        router.refresh()
      } else {
        toast.error(result.message)
      }
    } catch {
      toast.error("Could not complete this request. Please try again.")
    } finally {
      setIsPending(false)
    }
  }
  return { isPending, execute }
}

function PartnerFormDialog({ partner, defaultCommissionRate }: { partner?: Partner; defaultCommissionRate: number }) {
  const [open, setOpen] = useState(false)
  const { isPending, execute } = useAffiliateActionNotice()
  const [payoutDetails, setPayoutDetails] = useState<{ recipientName: string; bankName: string; accountNumber: string; paymentMethod: string } | null>(null)
  const [loadingPayout, setLoadingPayout] = useState(false)
  const primaryUrl = partner ? `${typeof window === "undefined" ? "https://lotuswellness.app" : window.location.origin}/?ref=${encodeURIComponent(partner.affiliateCode)}` : ""

  async function copyPrimaryLink() {
    try {
      await navigator.clipboard.writeText(primaryUrl)
      toast.success("Primary link copied.")
    } catch {
      toast.error("Could not copy the link. Select and copy it manually.")
    }
  }

  async function revealPayoutDetails() {
    if (!partner) return
    setLoadingPayout(true)
    const details = await getAffiliatePayoutDetails(String(partner.id)).catch(() => null)
    setPayoutDetails(details)
    setLoadingPayout(false)
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      {partner ? <Button type="button" variant="outline" size="sm"><Pencil data-icon="inline-start" />Edit</Button> : <Button type="button"><Plus data-icon="inline-start" />Add partner</Button>}
    </DialogTrigger>
    <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{partner ? "Partner details" : "Add affiliate partner"}</DialogTitle>
        <DialogDescription>{partner ? "Update account details and commission terms. Partners cannot change commission rates." : "Create a partner profile, assign a unique code, and send a one-time account invitation."}</DialogDescription>
      </DialogHeader>
      <form action={async (formData) => {
        await execute(() => partner ? updateAffiliatePartner(formData) : createAffiliatePartner(formData), () => setOpen(false))
      }}>
        <FieldGroup className="gap-4">
          {partner && <input type="hidden" name="partnerId" value={partner.id} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldControl label="Partner name" htmlFor={`partner-name-${partner?.id ?? "new"}`}>
              <Input id={`partner-name-${partner?.id ?? "new"}`} name="name" defaultValue={partner?.name} maxLength={120} required />
            </FieldControl>
            <FieldControl label="Email address" htmlFor={`partner-email-${partner?.id ?? "new"}`}>
              <Input id={`partner-email-${partner?.id ?? "new"}`} name="email" type="email" defaultValue={partner?.email} maxLength={254} required />
            </FieldControl>
            <FieldControl label="Phone (optional)" htmlFor={`partner-phone-${partner?.id ?? "new"}`}>
              <Input id={`partner-phone-${partner?.id ?? "new"}`} name="phone" type="tel" defaultValue={partner?.phone ?? ""} maxLength={40} />
            </FieldControl>
            <FieldControl label="Website or social channel" htmlFor={`partner-channel-${partner?.id ?? "new"}`}>
              <Input id={`partner-channel-${partner?.id ?? "new"}`} name="channel" defaultValue={partner?.channel ?? ""} maxLength={160} />
            </FieldControl>
            <FieldControl label="Affiliate code" htmlFor={`partner-code-${partner?.id ?? "new"}`} description="3–32 uppercase letters, digits, underscores, or hyphens.">
              <Input id={`partner-code-${partner?.id ?? "new"}`} name="affiliateCode" defaultValue={partner?.affiliateCode} minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,31}" required />
            </FieldControl>
            <FieldControl label="Commission rate (%)" htmlFor={`partner-rate-${partner?.id ?? "new"}`}>
              <Input id={`partner-rate-${partner?.id ?? "new"}`} name="commissionRate" type="number" min="0" max="100" step="0.01" defaultValue={partner?.commissionRate ?? defaultCommissionRate} required />
            </FieldControl>
          </div>
          {partner && <FieldControl label="Account status" htmlFor={`partner-status-${partner.id}`}>
            <Select name="status" defaultValue={partner.status}>
              <SelectTrigger id={`partner-status-${partner.id}`} className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>
                <SelectItem value="pending_invite">Invite pending</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
                <SelectItem value="disabled">Disabled</SelectItem>
              </SelectGroup></SelectContent>
            </Select>
          </FieldControl>}
          {partner && <div className="rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-sm font-medium">Primary referral link</p><p className="mt-1 break-all text-xs text-muted-foreground">{primaryUrl}</p></div>
              <Button type="button" variant="outline" size="sm" onClick={copyPrimaryLink}><Copy data-icon="inline-start" />Copy</Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{partner.totalClicks} clicks · {partner.uniqueVisitors} unique visitors</span>
              <span aria-hidden="true">·</span><span>{partner.totalReferrals} referred bookings</span>
              {partner.status === "pending_invite" && <Button type="button" variant="outline" size="sm" onClick={() => void execute(async () => resendAffiliateInvite(String(partner.id)))}><Send data-icon="inline-start" />Resend invite</Button>}
            </div>
            <Button type="button" variant="ghost" size="sm" className="mt-2" disabled={loadingPayout} onClick={() => void revealPayoutDetails()}>
              {loadingPayout ? "Loading payout details…" : "View encrypted payout details"}
            </Button>
            {payoutDetails && <p className="mt-2 break-words text-sm text-muted-foreground">{payoutDetails.recipientName} · {payoutDetails.bankName} · {payoutDetails.accountNumber} · {payoutDetails.paymentMethod}</p>}
            {payoutDetails === null && !loadingPayout && <p className="sr-only" aria-live="polite">No payout details loaded.</p>}
          </div>}
          <DialogFooter>
            <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : partner ? "Save partner" : "Create and invite"}</Button>
          </DialogFooter>
        </FieldGroup>
      </form>
    </DialogContent>
  </Dialog>
}

function SettingsPanel({ snapshot }: { snapshot: Snapshot }) {
  const { isPending, execute } = useAffiliateActionNotice()
  const [settings, setSettings] = useState(snapshot.settings)
  return <Card>
    <CardHeader><CardTitle className="flex items-center gap-2"><Settings2 aria-hidden="true" />Program settings</CardTitle><CardDescription>These values are applied to future attributions and partner portal access.</CardDescription></CardHeader>
    <CardContent>
      <form action={async (formData) => {
        await execute(() => updateAffiliateSettings(formData))
      }}>
        <FieldGroup className="gap-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldControl label="Default commission rate (%)" htmlFor="affiliate-default-rate">
              <Input id="affiliate-default-rate" name="defaultCommissionRate" type="number" min="0" max="100" step="0.01" value={settings.defaultCommissionRate} onChange={(event) => setSettings((current) => ({ ...current, defaultCommissionRate: Number(event.target.value) }))} required />
            </FieldControl>
            <FieldControl label="Attribution window (days)" htmlFor="affiliate-attribution-days">
              <Input id="affiliate-attribution-days" name="attributionDays" type="number" min="1" max="365" value={settings.attributionDays} onChange={(event) => setSettings((current) => ({ ...current, attributionDays: Number(event.target.value) }))} required />
            </FieldControl>
            <FieldControl label="Cancellation and refund policy" htmlFor="affiliate-cancellation-policy">
              <Select name="cancellationPolicy" value={settings.cancellationPolicy} onValueChange={(value) => setSettings((current) => ({ ...current, cancellationPolicy: value as Snapshot["settings"]["cancellationPolicy"] }))}>
                <SelectTrigger id="affiliate-cancellation-policy" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectGroup><SelectItem value="cancel_unpaid">Cancel unpaid commissions</SelectItem><SelectItem value="reject_unpaid">Reject unpaid commissions</SelectItem></SelectGroup></SelectContent>
              </Select>
            </FieldControl>
          </div>
          <Field orientation="horizontal" className="items-start justify-between rounded-lg border border-border p-4">
            <div><FieldLabel htmlFor="affiliate-self-link">Allow partners to create campaign links</FieldLabel><FieldDescription>Partners can create additional campaign links from their dashboard.</FieldDescription></div>
            <Switch id="affiliate-self-link" name="partnerLinkCreationEnabled" checked={settings.partnerLinkCreationEnabled} onCheckedChange={(value) => setSettings((current) => ({ ...current, partnerLinkCreationEnabled: value }))} />
          </Field>
          <Field orientation="horizontal" className="items-start justify-between rounded-lg border border-border p-4">
            <div><FieldLabel htmlFor="affiliate-show-booking-value">Show booking value to partners</FieldLabel><FieldDescription>When disabled, partner history omits customer booking values.</FieldDescription></div>
            <Switch id="affiliate-show-booking-value" name="partnerBookingValueVisible" checked={settings.partnerBookingValueVisible} onCheckedChange={(value) => setSettings((current) => ({ ...current, partnerBookingValueVisible: value }))} />
          </Field>
          <div className="flex justify-end"><Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Save settings"}</Button></div>
        </FieldGroup>
      </form>
    </CardContent>
  </Card>
}

function ClickAnalytics({ activity }: { activity: Snapshot["clickActivity"] }) {
  const [period, setPeriod] = useState<"day" | "week" | "month">("day")
  const grouped = [...activity[period]].sort((a, b) => b.bucket.localeCompare(a.bucket)).slice(0, period === "day" ? 14 : 12)
  return <Card>
    <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
      <div><CardTitle>Traffic activity</CardTitle><CardDescription>Distinct visitors are counted separately for each selected period.</CardDescription></div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">Group by
        <select aria-label="Group click activity by" className="h-9 rounded-md border border-input bg-background px-3 text-foreground" value={period} onChange={(event) => setPeriod(event.target.value as typeof period)}>
          <option value="day">Day</option><option value="week">Week</option><option value="month">Month</option>
        </select>
      </label>
    </CardHeader>
    <CardContent>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>{period === "day" ? "Date" : period === "week" ? "Week starting" : "Month"}</TableHead><TableHead className="text-right">Clicks</TableHead><TableHead className="text-right">Unique visitors</TableHead></TableRow></TableHeader>
          <TableBody>{grouped.map((row) => <TableRow key={row.bucket}><TableCell>{period === "month" ? new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${row.bucket}-01T00:00:00Z`)) : shortDate(row.bucket)}</TableCell><TableCell className="text-right tabular-nums">{row.clicks}</TableCell><TableCell className="text-right tabular-nums">{row.uniqueVisitors}</TableCell></TableRow>)}
            {grouped.length === 0 && <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">No tracked traffic yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
    </CardContent>
  </Card>
}

function PartnerTable({ partners, defaultCommissionRate }: { partners: Snapshot["partners"]; defaultCommissionRate: number }) {
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [page, setPage] = useState(1)
  const filtered = useMemo(() => partners.filter((partner) => {
    const query = search.trim().toLowerCase()
    return (status === "all" || partner.status === status) && (!query || `${partner.name} ${partner.email} ${partner.affiliateCode} ${partner.channel ?? ""}`.toLowerCase().includes(query))
  }), [partners, search, status])
  const pageCount = Math.max(1, Math.ceil(filtered.length / 15))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * 15, currentPage * 15)
  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-64 flex-1 flex-wrap gap-2">
        <Input aria-label="Search partners" placeholder="Search name, email, code, channel" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} className="max-w-sm" />
        <select aria-label="Filter partners by status" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
          <option value="all">All statuses</option><option value="active">Active</option><option value="pending_invite">Invite pending</option><option value="suspended">Suspended</option><option value="disabled">Disabled</option>
        </select>
      </div>
      <PartnerFormDialog defaultCommissionRate={defaultCommissionRate} />
    </div>
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <TableHeader><TableRow><TableHead>Partner</TableHead><TableHead>Status</TableHead><TableHead>Traffic</TableHead><TableHead>Bookings</TableHead><TableHead>Commission</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
        <TableBody>{visible.map((partner) => <TableRow key={partner.id}>
          <TableCell className="min-w-52"><p className="font-medium">{partner.name}</p><p className="text-xs text-muted-foreground">{partner.email}</p><p className="mt-1 font-mono text-xs text-primary">{partner.affiliateCode}</p></TableCell>
          <TableCell><StatusBadge status={partner.status} /></TableCell>
          <TableCell className="min-w-28 tabular-nums"><p>{partner.totalClicks} clicks</p><p className="text-xs text-muted-foreground">{partner.uniqueVisitors} unique</p></TableCell>
          <TableCell className="min-w-28 tabular-nums"><p>{partner.totalReferrals} referred</p><p className="text-xs text-muted-foreground">{partner.completedBookings} completed</p></TableCell>
          <TableCell className="min-w-36"><p className="font-medium tabular-nums">{money(partner.referredRevenueVnd)}</p><p className="text-xs text-muted-foreground">{partner.commissionRate}% rate</p></TableCell>
          <TableCell className="text-right"><PartnerFormDialog partner={partner} defaultCommissionRate={defaultCommissionRate} /></TableCell>
        </TableRow>)}
          {visible.length === 0 && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No partners match these filters.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <span>{filtered.length} partner{filtered.length === 1 ? "" : "s"} · Page {currentPage} of {pageCount}</span>
      <div className="flex items-center gap-2"><Button type="button" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft data-icon="inline-start" />Previous</Button><Button type="button" variant="outline" size="sm" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>Next<ChevronRight data-icon="inline-end" /></Button></div>
    </div>
  </div>
}

function LinkTable({ links }: { links: Snapshot["links"] }) {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const filtered = links.filter((link) => `${link.partnerName} ${link.campaignName} ${link.linkCode}`.toLowerCase().includes(search.toLowerCase()))
  const pageCount = Math.max(1, Math.ceil(filtered.length / 15))
  const visible = filtered.slice((Math.min(page, pageCount) - 1) * 15, Math.min(page, pageCount) * 15)
  const { execute } = useAffiliateActionNotice()
  async function copy(url: string) {
    try { await navigator.clipboard.writeText(url); toast.success("Affiliate link copied.") }
    catch { toast.error("Could not copy the link.") }
  }
  return <Card>
    <CardHeader><CardTitle>Campaign links</CardTitle><CardDescription>Each URL preserves the partner and campaign attribution through the booking flow.</CardDescription></CardHeader>
    <CardContent className="flex flex-col gap-4">
      <Input aria-label="Search campaign links" placeholder="Search partner or campaign" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} />
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table><TableHeader><TableRow><TableHead>Partner / campaign</TableHead><TableHead>Visits</TableHead><TableHead>Status</TableHead><TableHead>Link</TableHead><TableHead className="text-right">Manage</TableHead></TableRow></TableHeader>
          <TableBody>{visible.map((link) => <TableRow key={link.id}>
            <TableCell className="min-w-48"><p className="font-medium">{link.partnerName}</p><p className="text-xs text-muted-foreground">{link.campaignName}{link.isPrimary ? " · primary" : ""}</p></TableCell>
            <TableCell className="min-w-24 tabular-nums">{link.clickCount}<p className="text-xs text-muted-foreground">{link.uniqueVisitors} unique</p></TableCell>
            <TableCell><Badge variant={link.active ? "secondary" : "outline"}>{link.active ? "Active" : "Paused"}</Badge></TableCell>
            <TableCell className="min-w-56"><a href={link.url} target="_blank" rel="noreferrer" className="inline-flex max-w-64 items-center gap-1 truncate text-xs text-primary underline-offset-4 hover:underline"><span className="truncate">{link.url}</span><ArrowUpRight aria-hidden="true" /></a></TableCell>
            <TableCell className="text-right"><Button type="button" variant="outline" size="sm" onClick={() => void copy(link.url)}><Copy data-icon="inline-start" />Copy</Button><Button type="button" variant="ghost" size="sm" className="ml-1" onClick={() => void execute(() => setAffiliateLinkActive(String(link.id), !link.active))}>{link.active ? "Pause" : "Enable"}</Button></TableCell>
          </TableRow>)}
            {visible.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No campaign links found.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground"><span>{filtered.length} links · Page {Math.min(page, pageCount)} of {pageCount}</span><div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(value - 1, 1))}>Previous</Button><Button type="button" variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(value + 1, pageCount))}>Next</Button></div></div>
    </CardContent>
  </Card>
}

function CreateCampaignLink({ partners }: { partners: Snapshot["partners"] }) {
  const { isPending, execute } = useAffiliateActionNotice()
  return <Card>
    <CardHeader><CardTitle>Create campaign link</CardTitle><CardDescription>Assign a unique trackable link to a partner and a local landing page.</CardDescription></CardHeader>
    <CardContent>
      <form action={async (formData) => { await execute(() => createAffiliateLink(formData)) }}>
        <FieldGroup className="gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <FieldControl label="Partner" htmlFor="new-link-partner">
              <Select name="partnerId" required>
                <SelectTrigger id="new-link-partner" className="w-full"><SelectValue placeholder="Select a partner" /></SelectTrigger>
                <SelectContent><SelectGroup>{partners.map((partner) => <SelectItem key={partner.id} value={String(partner.id)}>{partner.name} · {partner.affiliateCode}</SelectItem>)}</SelectGroup></SelectContent>
              </Select>
            </FieldControl>
            <FieldControl label="Campaign name" htmlFor="new-link-campaign"><Input id="new-link-campaign" name="campaignName" maxLength={120} required /></FieldControl>
            <FieldControl label="Landing path" htmlFor="new-link-target"><Input id="new-link-target" name="targetPath" defaultValue="/" maxLength={500} required /></FieldControl>
          </div>
          <div className="flex justify-end"><Button type="submit" disabled={isPending}><Plus data-icon="inline-start" />{isPending ? "Creating…" : "Create link"}</Button></div>
        </FieldGroup>
      </form>
    </CardContent>
  </Card>
}

function CommissionTable({ commissions }: { commissions: Snapshot["commissions"] }) {
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<number[]>([])
  const selectedPartnerId = commissions.find((commission) => selected.includes(commission.id))?.partnerId
  const filtered = useMemo(() => commissions.filter((commission) => {
    const query = search.trim().toLowerCase()
    return (status === "all" || commission.status === status) && (!query || `${commission.partnerName} ${commission.bookingReference} ${commission.serviceName}`.toLowerCase().includes(query))
  }), [commissions, search, status])
  const pageCount = Math.max(1, Math.ceil(filtered.length / 15))
  const visible = filtered.slice((Math.min(page, pageCount) - 1) * 15, Math.min(page, pageCount) * 15)
  const selectedRows = commissions.filter((commission) => selected.includes(commission.id))
  const { isPending, execute } = useAffiliateActionNotice()
  return <div className="flex flex-col gap-4">
    <div className="flex flex-wrap gap-2">
      <Input aria-label="Search commissions" placeholder="Search partner, booking, service" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} className="max-w-sm" />
      <select aria-label="Filter commissions by status" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>
        <option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="paid">Paid</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option>
      </select>
    </div>
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table><TableHeader><TableRow><TableHead><span className="sr-only">Select</span></TableHead><TableHead>Booking / partner</TableHead><TableHead>Service</TableHead><TableHead>Booking status</TableHead><TableHead>Base × rate</TableHead><TableHead>Commission</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
        <TableBody>{visible.map((commission) => {
          const checked = selected.includes(commission.id)
          const disabled = commission.status !== "approved" || (selectedPartnerId !== undefined && selectedPartnerId !== commission.partnerId)
          return <TableRow key={commission.id}>
            <TableCell><input aria-label={`Select commission for booking ${commission.bookingReference}`} type="checkbox" checked={checked} disabled={disabled} onChange={(event) => setSelected((current) => event.target.checked ? [...current, commission.id] : current.filter((id) => id !== commission.id))} className="size-4 accent-primary" /></TableCell>
            <TableCell className="min-w-44"><p className="font-medium">{commission.bookingReference}</p><p className="text-xs text-muted-foreground">{commission.partnerName} · {shortDate(commission.createdAt)}</p></TableCell>
            <TableCell className="min-w-32">{commission.serviceName}</TableCell>
            <TableCell className="min-w-28"><span className="text-sm">{statusLabel(commission.bookingStatus)}</span><p className="text-xs text-muted-foreground">Payment: {commission.paymentStatus}</p></TableCell>
            <TableCell className="min-w-32 text-sm tabular-nums">{money(commission.baseAmountVnd)} × {commission.commissionRate}%</TableCell>
            <TableCell className="min-w-32 font-medium tabular-nums">{money(commission.commissionAmountVnd)}</TableCell>
            <TableCell><StatusBadge status={commission.status} /></TableCell>
          </TableRow>
        })}
          {visible.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-muted-foreground">No commissions match these filters.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
    {selected.length > 0 && <Card className="border-primary/30 bg-primary/5">
      <CardHeader><CardTitle className="text-base">Record payout · {selectedRows.length} approved item{selectedRows.length === 1 ? "" : "s"} · {money(selectedRows.reduce((total, row) => total + row.commissionAmountVnd, 0))}</CardTitle><CardDescription>Payouts can contain commissions for one partner only. Verify the amount and payment reference before saving.</CardDescription></CardHeader>
      <CardContent><form action={async (formData) => {
        formData.set("commissionIds", selected.join(","))
        await execute(() => payAffiliateCommissions(formData), () => setSelected([]))
      }}>
        <FieldGroup className="gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <FieldControl label="Payment method" htmlFor="affiliate-payment-method"><Input id="affiliate-payment-method" name="paymentMethod" placeholder="Bank transfer" maxLength={60} required /></FieldControl>
            <FieldControl label="Transaction reference" htmlFor="affiliate-transaction-reference"><Input id="affiliate-transaction-reference" name="transactionReference" maxLength={120} /></FieldControl>
            <FieldControl label="Internal note" htmlFor="affiliate-payout-note"><Input id="affiliate-payout-note" name="note" maxLength={500} /></FieldControl>
          </div>
          <div className="flex flex-wrap justify-between gap-3"><Button type="button" variant="outline" onClick={() => setSelected([])}>Clear selection</Button><Button type="submit" disabled={isPending}><Wallet data-icon="inline-start" />{isPending ? "Recording…" : "Mark as paid"}</Button></div>
        </FieldGroup>
      </form></CardContent>
    </Card>}
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"><span>{filtered.length} commissions · Page {Math.min(page, pageCount)} of {pageCount}</span><div className="flex gap-2"><Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(value - 1, 1))}>Previous</Button><Button type="button" variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(value + 1, pageCount))}>Next</Button></div></div>
  </div>
}

function Leaderboard({ partners }: { partners: Snapshot["partners"] }) {
  const leaders = [...partners].sort((a, b) => b.completedBookings - a.completedBookings || b.referredRevenueVnd - a.referredRevenueVnd).slice(0, 8)
  return <Card>
    <CardHeader><CardTitle>Partner leaderboard</CardTitle><CardDescription>Ranked by completed referred bookings, then completed booking revenue.</CardDescription></CardHeader>
    <CardContent className="overflow-x-auto">
      <Table><TableHeader><TableRow><TableHead>Partner</TableHead><TableHead className="text-right">Completed</TableHead><TableHead className="text-right">Referred revenue</TableHead></TableRow></TableHeader><TableBody>
        {leaders.map((partner) => <TableRow key={partner.id}><TableCell><p className="font-medium">{partner.name}</p><p className="text-xs text-muted-foreground">{partner.affiliateCode}</p></TableCell><TableCell className="text-right tabular-nums">{partner.completedBookings}</TableCell><TableCell className="text-right tabular-nums">{money(partner.referredRevenueVnd)}</TableCell></TableRow>)}
        {leaders.length === 0 && <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">Partner performance will appear after visits and bookings are tracked.</TableCell></TableRow>}
      </TableBody></Table>
    </CardContent>
  </Card>
}

function AffiliatePayoutHistory({ payouts }: { payouts: Snapshot["payouts"] }) {
  return <Card>
    <CardHeader><CardTitle>Recorded payouts</CardTitle><CardDescription>Payment method, transaction reference, and the partner tied to each completed payout.</CardDescription></CardHeader>
    <CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Partner</TableHead><TableHead>Paid on</TableHead><TableHead>Amount</TableHead><TableHead>Method / reference</TableHead><TableHead>Note</TableHead></TableRow></TableHeader><TableBody>
      {payouts.map((payout) => <TableRow key={payout.id}><TableCell>{payout.partnerName}</TableCell><TableCell>{shortDate(payout.paidAt)}</TableCell><TableCell className="font-medium tabular-nums">{money(payout.amountVnd)}</TableCell><TableCell><p>{payout.paymentMethod}</p><p className="text-xs text-muted-foreground">{payout.transactionReference || "No reference"}</p></TableCell><TableCell className="max-w-64 whitespace-normal text-sm text-muted-foreground">{payout.note || "—"}</TableCell></TableRow>)}
      {payouts.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No payouts recorded yet.</TableCell></TableRow>}
    </TableBody></Table></CardContent>
  </Card>
}

function RecentAffiliateActivity({ activity }: { activity: Snapshot["activity"] }) {
  return <Card>
    <CardHeader><CardTitle>Recent program activity</CardTitle><CardDescription>Administrative and partner account events. Sensitive payout details are intentionally omitted.</CardDescription></CardHeader>
    <CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Event</TableHead><TableHead>Partner</TableHead><TableHead>Actor</TableHead><TableHead>Date</TableHead></TableRow></TableHeader><TableBody>
      {activity.map((event) => <TableRow key={event.id}><TableCell className="capitalize">{event.action.replaceAll("_", " ")}</TableCell><TableCell>{event.partnerName ?? "—"}</TableCell><TableCell className="capitalize">{event.actorType}</TableCell><TableCell>{shortDate(event.createdAt)}</TableCell></TableRow>)}
      {activity.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">Program actions will appear here.</TableCell></TableRow>}
    </TableBody></Table></CardContent>
  </Card>
}

export function AffiliateManagement({ snapshot }: { snapshot: Snapshot }) {
  const total = snapshot.totals
  return <div className="flex flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-medium uppercase tracking-[0.18em] text-primary">LOTUS WELLNESS · PARTNER PROGRAM</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">Affiliate management</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Manage partner access, campaign attribution, and commission payouts without exposing customer details.</p></div>
      <PartnerFormDialog defaultCommissionRate={snapshot.settings.defaultCommissionRate} />
    </header>
    <section aria-label="Affiliate program metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Partners" value={`${total.activePartners} / ${total.partnerCount}`} detail="Active accounts out of all partners" icon={Users} />
      <MetricCard label="Tracked visits" value={total.clickCount.toLocaleString("vi-VN")} detail={`${total.uniqueVisitors.toLocaleString("vi-VN")} unique visitor estimates, across partner links`} icon={MousePointerClick} />
      <MetricCard label="Referred bookings" value={total.referralCount.toLocaleString("vi-VN")} detail={`${total.completedBookings} completed and paid eligibility reviews`} icon={BarChart3} />
      <MetricCard label="Commission accrued" value={money(total.accruedVnd)} detail={`${money(total.approvedVnd)} approved and awaiting payout`} icon={Wallet} />
    </section>
    <Tabs defaultValue="overview" className="flex flex-col gap-5">
      <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
        <TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="partners">Partners</TabsTrigger><TabsTrigger value="links">Campaign links</TabsTrigger><TabsTrigger value="commissions">Commissions</TabsTrigger><TabsTrigger value="settings">Settings</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="flex flex-col gap-5">
        <section aria-label="Commission totals" className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Pending" value={money(total.pendingVnd)} detail={`${total.pendingCommissionCount} commission records awaiting booking completion and payment`} icon={Wallet} />
          <MetricCard label="Approved" value={money(total.approvedVnd)} detail={`${total.approvedCommissionCount} records eligible for payout`} icon={Check} />
          <MetricCard label="Paid out" value={money(total.paidVnd)} detail="Recorded affiliate payouts" icon={ArrowDownToLine} />
        </section>
        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]"><ClickAnalytics activity={snapshot.clickActivity} /><Leaderboard partners={snapshot.partners} /></div>
        <RecentAffiliateActivity activity={snapshot.activity} />
      </TabsContent>
      <TabsContent value="partners"><PartnerTable partners={snapshot.partners} defaultCommissionRate={snapshot.settings.defaultCommissionRate} /></TabsContent>
      <TabsContent value="links" className="flex flex-col gap-5"><CreateCampaignLink partners={snapshot.partners} /><LinkTable links={snapshot.links} /></TabsContent>
      <TabsContent value="commissions" className="flex flex-col gap-5"><CommissionTable commissions={snapshot.commissions} /><AffiliatePayoutHistory payouts={snapshot.payouts} /></TabsContent>
      <TabsContent value="settings"><SettingsPanel snapshot={snapshot} /></TabsContent>
    </Tabs>
  </div>
}
