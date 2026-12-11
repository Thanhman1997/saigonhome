import "server-only"
import { and, count, desc, eq, sql, sum } from "drizzle-orm"
import { db } from "@/lib/db"
import {
  affiliateClicks,
  affiliateCommissions,
  affiliateLinks,
  affiliatePartners,
  affiliatePayouts,
  affiliateReferrals,
  affiliateSettings,
  bookings,
  services,
} from "@/lib/db/schema"
import type { AffiliatePartnerSession } from "@/lib/affiliate-auth"
import { decryptAffiliatePayoutDetails } from "@/lib/affiliate-security"
import { getSiteUrl } from "@/lib/site-url"

export async function getAffiliatePartnerDashboardData(partner: AffiliatePartnerSession) {
  const [settings] = await db.select({
    partnerLinkCreationEnabled: affiliateSettings.partnerLinkCreationEnabled,
    partnerBookingValueVisible: affiliateSettings.partnerBookingValueVisible,
    attributionDays: affiliateSettings.attributionDays,
  }).from(affiliateSettings).where(eq(affiliateSettings.id, 1)).limit(1)

  const [clickTotals] = await db.select({
    totalClicks: count(affiliateClicks.id),
    uniqueVisitors: sql<number>`count(distinct ${affiliateClicks.visitorHash})`,
  }).from(affiliateClicks).where(eq(affiliateClicks.partnerId, partner.id))
  const bookingStatuses = await db.select({ status: bookings.status, value: count(affiliateReferrals.id) })
    .from(affiliateReferrals)
    .innerJoin(bookings, eq(bookings.id, affiliateReferrals.bookingId))
    .where(eq(affiliateReferrals.partnerId, partner.id))
    .groupBy(bookings.status)
  const commissionStatuses = await db.select({
    status: affiliateCommissions.status,
    value: count(affiliateCommissions.id),
    amount: sum(affiliateCommissions.commissionAmountVnd),
  }).from(affiliateCommissions)
    .where(eq(affiliateCommissions.partnerId, partner.id))
    .groupBy(affiliateCommissions.status)

  const linksRaw = await db.select({
    id: affiliateLinks.id,
    linkCode: affiliateLinks.linkCode,
    campaignName: affiliateLinks.campaignName,
    targetPath: affiliateLinks.targetPath,
    active: affiliateLinks.active,
    isPrimary: affiliateLinks.isPrimary,
    createdAt: affiliateLinks.createdAt,
    clickCount: count(affiliateClicks.id),
  }).from(affiliateLinks)
    .leftJoin(affiliateClicks, eq(affiliateClicks.linkId, affiliateLinks.id))
    .where(eq(affiliateLinks.partnerId, partner.id))
    .groupBy(affiliateLinks.id)
    .orderBy(desc(affiliateLinks.isPrimary), desc(affiliateLinks.createdAt))
    .limit(100)
  const links = linksRaw.map((link) => {
    const url = new URL(link.targetPath, getSiteUrl())
    url.searchParams.set("ref", partner.affiliateCode)
    url.searchParams.set("campaign", link.linkCode)
    return { ...link, clickCount: Number(link.clickCount), url: url.href }
  })

  const bookingRows = await db.select({
    reference: bookings.reference,
    createdAt: bookings.createdAt,
    bookingDate: bookings.date,
    bookingStatus: bookings.status,
    serviceName: services.nameEn,
    bookingValueVnd: bookings.totalVnd,
    commissionAmountVnd: affiliateCommissions.commissionAmountVnd,
    commissionRate: affiliateCommissions.commissionRate,
    commissionStatus: affiliateCommissions.status,
    paidAt: affiliateCommissions.paidAt,
  }).from(affiliateReferrals)
    .innerJoin(bookings, eq(bookings.id, affiliateReferrals.bookingId))
    .innerJoin(services, eq(services.id, bookings.serviceId))
    .leftJoin(affiliateCommissions, eq(affiliateCommissions.referralId, affiliateReferrals.id))
    .where(eq(affiliateReferrals.partnerId, partner.id))
    .orderBy(desc(affiliateReferrals.attributedAt))
    .limit(100)

  const payouts = await db.select({
    id: affiliatePayouts.id,
    amountVnd: affiliatePayouts.amountVnd,
    paymentMethod: affiliatePayouts.paymentMethod,
    transactionReference: affiliatePayouts.transactionReference,
    note: affiliatePayouts.note,
    paidAt: affiliatePayouts.paidAt,
  }).from(affiliatePayouts)
    .where(and(eq(affiliatePayouts.partnerId, partner.id), eq(affiliatePayouts.status, "paid")))
    .orderBy(desc(affiliatePayouts.paidAt))
    .limit(100)

  const [partnerDetails] = await db.select({
    name: affiliatePartners.name,
    email: affiliatePartners.email,
    phone: affiliatePartners.phone,
    channel: affiliatePartners.channel,
    commissionRate: affiliatePartners.commissionRate,
    payoutDetailsEncrypted: affiliatePartners.payoutDetailsEncrypted,
  }).from(affiliatePartners)
    .where(and(eq(affiliatePartners.id, partner.id), eq(affiliatePartners.status, "active")))
    .limit(1)
  let payoutDetails = { recipientName: "", bankName: "", accountNumber: "", paymentMethod: "" }
  if (partnerDetails?.payoutDetailsEncrypted) {
    try {
      const details = JSON.parse(decryptAffiliatePayoutDetails(partnerDetails.payoutDetailsEncrypted, partner.id)) as Record<string, unknown>
      payoutDetails = {
        recipientName: typeof details.recipientName === "string" ? details.recipientName : "",
        bankName: typeof details.bankName === "string" ? details.bankName : "",
        accountNumber: typeof details.accountNumber === "string" ? details.accountNumber : "",
        paymentMethod: typeof details.paymentMethod === "string" ? details.paymentMethod : "",
      }
    } catch {
      payoutDetails = { recipientName: "", bankName: "", accountNumber: "", paymentMethod: "" }
    }
  }

  const commissionTotals = new Map(commissionStatuses.map((row) => [row.status, { count: Number(row.value), amountVnd: Number(row.amount ?? 0) }]))
  const statusCounts = new Map(bookingStatuses.map((row) => [row.status, Number(row.value)]))
  return {
    partner: {
      id: partner.id,
      name: partnerDetails?.name ?? partner.name,
      email: partnerDetails?.email ?? partner.email,
      phone: partnerDetails?.phone ?? "",
      channel: partnerDetails?.channel ?? "",
      affiliateCode: partner.affiliateCode,
      commissionRate: Number(partnerDetails?.commissionRate ?? 0),
    },
    settings: {
      partnerLinkCreationEnabled: settings?.partnerLinkCreationEnabled ?? false,
      partnerBookingValueVisible: settings?.partnerBookingValueVisible ?? false,
      attributionDays: settings?.attributionDays ?? 30,
    },
    links,
    bookings: bookingRows.map((booking) => ({
      ...booking,
      bookingValueVnd: settings?.partnerBookingValueVisible ? Number(booking.bookingValueVnd ?? 0) : null,
      commissionAmountVnd: Number(booking.commissionAmountVnd ?? 0),
      commissionRate: Number(booking.commissionRate ?? 0),
    })),
    payouts: payouts.map((payout) => ({ ...payout, amountVnd: Number(payout.amountVnd) })),
    payoutDetails,
    totals: {
      totalClicks: Number(clickTotals?.totalClicks ?? 0),
      uniqueVisitors: Number(clickTotals?.uniqueVisitors ?? 0),
      totalReferrals: [...statusCounts.values()].reduce((total, value) => total + value, 0),
      pendingBookings: statusCounts.get("pending") ?? 0,
      confirmedBookings: statusCounts.get("confirmed") ?? 0,
      completedBookings: statusCounts.get("completed") ?? 0,
      totalCommissionVnd: (["pending", "approved", "paid"] as const).reduce((total, key) => total + (commissionTotals.get(key)?.amountVnd ?? 0), 0),
      pendingCommissionVnd: commissionTotals.get("pending")?.amountVnd ?? 0,
      approvedCommissionVnd: commissionTotals.get("approved")?.amountVnd ?? 0,
      paidCommissionVnd: commissionTotals.get("paid")?.amountVnd ?? 0,
      pendingCommissionCount: commissionTotals.get("pending")?.count ?? 0,
      approvedCommissionCount: commissionTotals.get("approved")?.count ?? 0,
    },
  }
}

