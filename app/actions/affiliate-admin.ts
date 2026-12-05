"use server"

import { randomBytes } from "node:crypto"
import { and, count, desc, eq, gt, inArray, isNull, sql, sum } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/admin-auth"
import { db } from "@/lib/db"
import {
  affiliateAuditLogs,
  affiliateAuthTokens,
  affiliateClicks,
  affiliateCommissionEvents,
  affiliateCommissions,
  affiliateLinks,
  affiliatePartners,
  affiliatePayouts,
  affiliateReferrals,
  affiliateSessions,
  affiliateSettings,
  bookings,
  services,
} from "@/lib/db/schema"
import { createOpaqueToken, decryptAffiliatePayoutDetails, hashOpaqueToken } from "@/lib/affiliate-security"
import { getEmailSiteUrl, getSiteUrl } from "@/lib/site-url"
import { escapeHtml } from "@/lib/security"
import { sendTransactionalEmail } from "@/lib/transactional-email"

const ADMIN_ACTOR = () => process.env.ADMIN_EMAIL?.trim().toLowerCase() || "admin"
const AFFILIATE_ADMIN_PATH = "/admin/affiliates"

export type AffiliateActionResult = { ok: boolean; message: string }

function field(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim()
}

function parsePartnerId(value: string) {
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function makePrimaryLinkCode(affiliateCode: string) {
  return affiliateCode.toLowerCase()
}

function invitationUrl(token: string) {
  const url = new URL("/affiliate/accept", getEmailSiteUrl())
  url.searchParams.set("token", token)
  return url.href
}

async function sendPartnerInvitation(email: string, name: string, token: string) {
  const url = invitationUrl(token)
  return sendTransactionalEmail({
    to: email,
    subject: "Your Lotus Wellness affiliate invitation",
    text: `Hello ${name},\n\nSet up your Lotus Wellness affiliate account using this secure, one-time link (expires in 48 hours):\n${url}\n\nIf you were not expecting this invitation, you can ignore this email.`,
    idempotencyKey: `affiliate-invite-${hashOpaqueToken(token)}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#26362f"><p style="font-size:12px;letter-spacing:2px">LOTUS WELLNESS</p><h1>Your affiliate invitation</h1><p>Hello ${escapeHtml(name)},</p><p>Set up your partner account using this secure, one-time link. It expires in 48 hours.</p><p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 18px;background:#496653;color:#fff;text-decoration:none;border-radius:6px">Set up your account</a></p><p style="font-size:13px;color:#66716a">If you were not expecting this invitation, you can ignore this email.</p></div>`,
  })
}

function auditDetails(details: Record<string, unknown>) {
  return details
}

export async function getAffiliateAdminSnapshot() {
  await assertAdmin()
  const [settings] = await db.select().from(affiliateSettings).where(eq(affiliateSettings.id, 1)).limit(1)
  const partners = await db.select({
    id: affiliatePartners.id,
    name: affiliatePartners.name,
    email: affiliatePartners.email,
    phone: affiliatePartners.phone,
    channel: affiliatePartners.channel,
    affiliateCode: affiliatePartners.affiliateCode,
    commissionRate: affiliatePartners.commissionRate,
    status: affiliatePartners.status,
    joinedAt: affiliatePartners.joinedAt,
    createdAt: affiliatePartners.createdAt,
    lastLoginAt: affiliatePartners.lastLoginAt,
  }).from(affiliatePartners).orderBy(desc(affiliatePartners.createdAt)).limit(250)

  const clicks = await db.select({
    partnerId: affiliateClicks.partnerId,
    totalClicks: count(affiliateClicks.id),
    uniqueVisitors: sql<number>`count(distinct ${affiliateClicks.visitorHash})`,
  }).from(affiliateClicks).groupBy(affiliateClicks.partnerId)

  const referrals = await db.select({
    partnerId: affiliateReferrals.partnerId,
    totalReferrals: count(affiliateReferrals.id),
    completedBookings: sql<number>`count(*) filter (where ${bookings.status} = 'completed')`,
    referredRevenueVnd: sql<number>`coalesce(sum(${bookings.totalVnd}) filter (where ${bookings.status} = 'completed'), 0)`,
  }).from(affiliateReferrals)
    .innerJoin(bookings, eq(bookings.id, affiliateReferrals.bookingId))
    .groupBy(affiliateReferrals.partnerId)

  const commissionsByStatus = await db.select({
    status: affiliateCommissions.status,
    commissionCount: count(affiliateCommissions.id),
    amountVnd: sum(affiliateCommissions.commissionAmountVnd),
  }).from(affiliateCommissions).groupBy(affiliateCommissions.status)

  const linkRows = await db.select({
    id: affiliateLinks.id,
    partnerId: affiliateLinks.partnerId,
    partnerCode: affiliatePartners.affiliateCode,
    partnerName: affiliatePartners.name,
    linkCode: affiliateLinks.linkCode,
    campaignName: affiliateLinks.campaignName,
    targetPath: affiliateLinks.targetPath,
    active: affiliateLinks.active,
    isPrimary: affiliateLinks.isPrimary,
    createdAt: affiliateLinks.createdAt,
    clickCount: count(affiliateClicks.id),
    uniqueVisitors: sql<number>`count(distinct ${affiliateClicks.visitorHash})`,
  }).from(affiliateLinks)
    .innerJoin(affiliatePartners, eq(affiliatePartners.id, affiliateLinks.partnerId))
    .leftJoin(affiliateClicks, eq(affiliateClicks.linkId, affiliateLinks.id))
    .groupBy(affiliateLinks.id, affiliatePartners.affiliateCode, affiliatePartners.name)
    .orderBy(desc(affiliateLinks.createdAt))
    .limit(500)
  const links = linkRows.map((link) => {
    const url = new URL(link.targetPath, getSiteUrl())
    url.searchParams.set("ref", link.partnerCode)
    url.searchParams.set("campaign", link.linkCode)
    return { ...link, clickCount: Number(link.clickCount), uniqueVisitors: Number(link.uniqueVisitors), url: url.href }
  })
  const activitySince = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
  const loadClickActivity = async (period: "day" | "week" | "month", format: string, limit: number) => {
    const bucket = sql`date_trunc(${period}, ${affiliateClicks.clickedAt} AT TIME ZONE 'Asia/Ho_Chi_Minh')`
    const rows = await db.select({
      bucket: sql<string>`to_char(${bucket}, ${format})`,
      clicks: count(affiliateClicks.id),
      uniqueVisitors: sql<number>`count(distinct ${affiliateClicks.visitorHash})`,
    }).from(affiliateClicks)
      .where(gt(affiliateClicks.clickedAt, activitySince))
      .groupBy(bucket)
      .orderBy(bucket)
      .limit(limit)
    return rows.map((row) => ({ bucket: row.bucket, clicks: Number(row.clicks), uniqueVisitors: Number(row.uniqueVisitors) }))
  }
  const [dailyActivity, weeklyActivity, monthlyActivity] = await Promise.all([
    loadClickActivity("day", "YYYY-MM-DD", 365),
    loadClickActivity("week", "YYYY-MM-DD", 60),
    loadClickActivity("month", "YYYY-MM", 12),
  ])

  const payoutRows = await db.select({
    id: affiliatePayouts.id,
    partnerId: affiliatePayouts.partnerId,
    partnerName: affiliatePartners.name,
    amountVnd: affiliatePayouts.amountVnd,
    paymentMethod: affiliatePayouts.paymentMethod,
    transactionReference: affiliatePayouts.transactionReference,
    note: affiliatePayouts.note,
    status: affiliatePayouts.status,
    paidAt: affiliatePayouts.paidAt,
    createdAt: affiliatePayouts.createdAt,
  }).from(affiliatePayouts)
    .innerJoin(affiliatePartners, eq(affiliatePartners.id, affiliatePayouts.partnerId))
    .orderBy(desc(affiliatePayouts.paidAt))
    .limit(250)

  const auditActivity = await db.select({
    id: affiliateAuditLogs.id,
    actorType: affiliateAuditLogs.actorType,
    action: affiliateAuditLogs.action,
    entityType: affiliateAuditLogs.entityType,
    entityId: affiliateAuditLogs.entityId,
    partnerName: affiliatePartners.name,
    createdAt: affiliateAuditLogs.createdAt,
  }).from(affiliateAuditLogs)
    .leftJoin(affiliatePartners, eq(affiliatePartners.id, affiliateAuditLogs.subjectPartnerId))
    .orderBy(desc(affiliateAuditLogs.createdAt))
    .limit(50)

  const commissionRows = await db.select({
    id: affiliateCommissions.id,
    partnerId: affiliateCommissions.partnerId,
    partnerName: affiliatePartners.name,
    bookingReference: bookings.reference,
    bookingStatus: bookings.status,
    paymentStatus: bookings.paymentStatus,
    serviceName: services.nameEn,
    bookingDate: bookings.date,
    baseAmountVnd: affiliateCommissions.baseAmountVnd,
    commissionRate: affiliateCommissions.commissionRate,
    commissionAmountVnd: affiliateCommissions.commissionAmountVnd,
    status: affiliateCommissions.status,
    createdAt: affiliateCommissions.createdAt,
    approvedAt: affiliateCommissions.approvedAt,
    paidAt: affiliateCommissions.paidAt,
    payoutId: affiliateCommissions.payoutId,
  }).from(affiliateCommissions)
    .innerJoin(affiliatePartners, eq(affiliatePartners.id, affiliateCommissions.partnerId))
    .innerJoin(bookings, eq(bookings.id, affiliateCommissions.bookingId))
    .innerJoin(services, eq(services.id, bookings.serviceId))
    .orderBy(desc(affiliateCommissions.createdAt))
    .limit(250)

  const clickMap = new Map(clicks.map((row) => [row.partnerId, { totalClicks: Number(row.totalClicks), uniqueVisitors: Number(row.uniqueVisitors) }]))
  const referralMap = new Map(referrals.map((row) => [row.partnerId, {
    totalReferrals: Number(row.totalReferrals),
    completedBookings: Number(row.completedBookings),
    referredRevenueVnd: Number(row.referredRevenueVnd),
  }]))
  const partnerRows = partners.map((partner) => ({
    ...partner,
    commissionRate: Number(partner.commissionRate),
    ...(clickMap.get(partner.id) ?? { totalClicks: 0, uniqueVisitors: 0 }),
    ...(referralMap.get(partner.id) ?? { totalReferrals: 0, completedBookings: 0, referredRevenueVnd: 0 }),
  }))
  const commissions = commissionRows.map((commission) => ({
    ...commission,
    baseAmountVnd: Number(commission.baseAmountVnd),
    commissionRate: Number(commission.commissionRate),
    commissionAmountVnd: Number(commission.commissionAmountVnd),
  }))
  const activePartners = partnerRows.filter((partner) => partner.status === "active").length
  const statusTotals = new Map(commissionsByStatus.map((row) => [row.status, {
    count: Number(row.commissionCount),
    amountVnd: Number(row.amountVnd ?? 0),
  }]))
  const totalAccruedVnd = (["pending", "approved", "paid"] as const).reduce((total, status) => total + (statusTotals.get(status)?.amountVnd ?? 0), 0)

  return {
    settings: settings ? {
      defaultCommissionRate: Number(settings.defaultCommissionRate),
      attributionDays: settings.attributionDays,
      partnerLinkCreationEnabled: settings.partnerLinkCreationEnabled,
      partnerBookingValueVisible: settings.partnerBookingValueVisible,
      cancellationPolicy: settings.cancellationPolicy,
    } : {
      defaultCommissionRate: 0,
      attributionDays: 30,
      partnerLinkCreationEnabled: false,
      partnerBookingValueVisible: false,
      cancellationPolicy: "cancel_unpaid" as const,
    },
    partners: partnerRows,
    links,
    commissions,
    payouts: payoutRows.map((row) => ({ ...row, amountVnd: Number(row.amountVnd) })),
    activity: auditActivity,
    clickActivity: { day: dailyActivity, week: weeklyActivity, month: monthlyActivity },
    totals: {
      partnerCount: partnerRows.length,
      activePartners,
      clickCount: clicks.reduce((total, row) => total + Number(row.totalClicks), 0),
      uniqueVisitors: clicks.reduce((total, row) => total + Number(row.uniqueVisitors), 0),
      referralCount: referralMap.size ? [...referralMap.values()].reduce((total, row) => total + row.totalReferrals, 0) : 0,
      completedBookings: partnerRows.reduce((total, partner) => total + partner.completedBookings, 0),
      accruedVnd: totalAccruedVnd,
      pendingVnd: statusTotals.get("pending")?.amountVnd ?? 0,
      approvedVnd: statusTotals.get("approved")?.amountVnd ?? 0,
      paidVnd: statusTotals.get("paid")?.amountVnd ?? 0,
      pendingCommissionCount: statusTotals.get("pending")?.count ?? 0,
      approvedCommissionCount: statusTotals.get("approved")?.count ?? 0,
    },
  }
}

export async function createAffiliatePartner(formData: FormData): Promise<AffiliateActionResult> {
  await assertAdmin()
  const name = field(formData, "name")
  const email = field(formData, "email").toLowerCase()
  const phone = field(formData, "phone")
  const channel = field(formData, "channel")
  const affiliateCode = field(formData, "affiliateCode").toUpperCase()
  const commissionRate = Number(field(formData, "commissionRate"))
  if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { ok: false, message: "Enter a valid partner name and email." }
  if (phone.length > 40 || channel.length > 160) return { ok: false, message: "Phone or channel is too long." }
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(affiliateCode)) return { ok: false, message: "Affiliate code must be 3–32 uppercase letters, numbers, underscores, or hyphens." }
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) return { ok: false, message: "Commission rate must be between 0 and 100%." }

  const rawToken = createOpaqueToken()
  try {
    await db.transaction(async (tx) => {
      const [partner] = await tx.insert(affiliatePartners).values({
        name,
        email,
        phone: phone || null,
        channel: channel || null,
        affiliateCode,
        commissionRate: commissionRate.toFixed(2),
        status: "pending_invite",
      }).returning({ id: affiliatePartners.id })
      const linkCode = makePrimaryLinkCode(affiliateCode)
      await tx.insert(affiliateLinks).values({
        partnerId: partner.id,
        linkCode,
        campaignName: "Primary link",
        targetPath: "/",
        active: true,
        isPrimary: true,
        createdBy: ADMIN_ACTOR(),
      })
      await tx.insert(affiliateAuthTokens).values({
        partnerId: partner.id,
        purpose: "invite",
        tokenHash: hashOpaqueToken(rawToken),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      })
      await tx.insert(affiliateAuditLogs).values({
        actorType: "admin",
        actorIdentifier: ADMIN_ACTOR(),
        subjectPartnerId: partner.id,
        action: "partner_created",
        entityType: "partner",
        entityId: partner.id,
        details: auditDetails({ email, affiliateCode, commissionRate }),
      })
    })
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505") {
      return { ok: false, message: "That email or affiliate code is already in use." }
    }
    throw error
  }

  const sent = await sendPartnerInvitation(email, name, rawToken).catch(() => false)
  revalidatePath(AFFILIATE_ADMIN_PATH)
  return {
    ok: true,
    message: sent ? "Partner created and invitation sent." : "Partner created, but the invitation email could not be sent. Use Resend invite to try again.",
  }
}

export async function resendAffiliateInvite(partnerIdValue: string): Promise<AffiliateActionResult> {
  await assertAdmin()
  const partnerId = parsePartnerId(partnerIdValue)
  if (!partnerId) return { ok: false, message: "Invalid partner." }
  const [partner] = await db.select({ id: affiliatePartners.id, name: affiliatePartners.name, email: affiliatePartners.email, status: affiliatePartners.status, passwordHash: affiliatePartners.passwordHash })
    .from(affiliatePartners).where(eq(affiliatePartners.id, partnerId)).limit(1)
  if (!partner || partner.status !== "pending_invite" || partner.passwordHash) return { ok: false, message: "Only a pending partner can receive an invitation." }

  const rawToken = createOpaqueToken()
  await db.transaction(async (tx) => {
    await tx.update(affiliateAuthTokens).set({ usedAt: new Date() }).where(and(
      eq(affiliateAuthTokens.partnerId, partner.id),
      eq(affiliateAuthTokens.purpose, "invite"),
      isNull(affiliateAuthTokens.usedAt),
    ))
    await tx.insert(affiliateAuthTokens).values({
      partnerId: partner.id,
      purpose: "invite",
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
    })
    await tx.insert(affiliateAuditLogs).values({
      actorType: "admin", actorIdentifier: ADMIN_ACTOR(), subjectPartnerId: partner.id,
      action: "partner_invite_resent", entityType: "partner", entityId: partner.id,
    })
  })
  const sent = await sendPartnerInvitation(partner.email, partner.name, rawToken).catch(() => false)
  revalidatePath(AFFILIATE_ADMIN_PATH)
  return { ok: sent, message: sent ? "Invitation sent." : "The invitation email could not be sent." }
}

export async function updateAffiliatePartner(formData: FormData): Promise<AffiliateActionResult> {
  await assertAdmin()
  const partnerId = parsePartnerId(field(formData, "partnerId"))
  const name = field(formData, "name")
  const email = field(formData, "email").toLowerCase()
  const phone = field(formData, "phone")
  const channel = field(formData, "channel")
  const affiliateCode = field(formData, "affiliateCode").toUpperCase()
  const commissionRate = Number(field(formData, "commissionRate"))
  const status = field(formData, "status")
  if (!partnerId || !name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { ok: false, message: "Enter valid partner details." }
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(affiliateCode) || !Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) return { ok: false, message: "Check the affiliate code and commission rate." }
  if (!(status === "pending_invite" || status === "active" || status === "suspended" || status === "disabled")) return { ok: false, message: "Invalid partner status." }
  if (phone.length > 40 || channel.length > 160) return { ok: false, message: "Phone or channel is too long." }

  try {
    await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: affiliatePartners.id, status: affiliatePartners.status, passwordHash: affiliatePartners.passwordHash })
        .from(affiliatePartners).where(eq(affiliatePartners.id, partnerId)).for("update").limit(1)
      if (!existing) throw new Error("PARTNER_NOT_FOUND")
      if (status === "active" && !existing.passwordHash) throw new Error("PARTNER_MUST_ACCEPT_INVITE")
      await tx.update(affiliatePartners).set({
        name, email, phone: phone || null, channel: channel || null,
        affiliateCode, commissionRate: commissionRate.toFixed(2), status, updatedAt: new Date(),
      }).where(eq(affiliatePartners.id, partnerId))
      if (status !== "active") {
        await tx.update(affiliateSessions).set({ revokedAt: new Date() }).where(and(
          eq(affiliateSessions.partnerId, partnerId), isNull(affiliateSessions.revokedAt),
        ))
      }
      await tx.insert(affiliateAuditLogs).values({
        actorType: "admin", actorIdentifier: ADMIN_ACTOR(), subjectPartnerId: partnerId,
        action: "partner_updated", entityType: "partner", entityId: partnerId,
        details: auditDetails({ fromStatus: existing.status, toStatus: status, commissionRate, affiliateCode }),
      })
    })
  } catch (error) {
    if (error instanceof Error && error.message === "PARTNER_NOT_FOUND") return { ok: false, message: "Partner not found." }
    if (error instanceof Error && error.message === "PARTNER_MUST_ACCEPT_INVITE") return { ok: false, message: "The partner must accept the invitation before activation." }
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505") return { ok: false, message: "That email or affiliate code is already in use." }
    throw error
  }
  revalidatePath(AFFILIATE_ADMIN_PATH)
  revalidatePath("/affiliate")
  return { ok: true, message: "Partner details saved." }
}

export async function updateAffiliateSettings(formData: FormData): Promise<AffiliateActionResult> {
  await assertAdmin()
  const defaultCommissionRate = Number(field(formData, "defaultCommissionRate"))
  const attributionDays = Number(field(formData, "attributionDays"))
  const cancellationPolicy = field(formData, "cancellationPolicy")
  const partnerLinkCreationEnabled = formData.get("partnerLinkCreationEnabled") === "on"
  const partnerBookingValueVisible = formData.get("partnerBookingValueVisible") === "on"
  if (!Number.isFinite(defaultCommissionRate) || defaultCommissionRate < 0 || defaultCommissionRate > 100) return { ok: false, message: "Default commission must be between 0 and 100%." }
  if (!Number.isInteger(attributionDays) || attributionDays < 1 || attributionDays > 365) return { ok: false, message: "Attribution window must be between 1 and 365 days." }
  if (cancellationPolicy !== "cancel_unpaid" && cancellationPolicy !== "reject_unpaid") return { ok: false, message: "Select a valid cancellation policy." }
  await db.insert(affiliateSettings).values({
    id: 1,
    defaultCommissionRate: defaultCommissionRate.toFixed(2),
    attributionDays,
    partnerLinkCreationEnabled,
    partnerBookingValueVisible,
    cancellationPolicy,
    updatedBy: ADMIN_ACTOR(),
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: affiliateSettings.id,
    set: {
      defaultCommissionRate: defaultCommissionRate.toFixed(2),
      attributionDays,
      partnerLinkCreationEnabled,
      partnerBookingValueVisible,
      cancellationPolicy,
      updatedBy: ADMIN_ACTOR(),
      updatedAt: new Date(),
    },
  })
  await db.insert(affiliateAuditLogs).values({
    actorType: "admin", actorIdentifier: ADMIN_ACTOR(), action: "affiliate_settings_updated",
    entityType: "settings", entityId: 1,
    details: auditDetails({ defaultCommissionRate, attributionDays, partnerLinkCreationEnabled, partnerBookingValueVisible, cancellationPolicy }),
  })
  revalidatePath(AFFILIATE_ADMIN_PATH)
  revalidatePath("/affiliate")
  return { ok: true, message: "Affiliate settings saved." }
}

export async function createAffiliateLink(formData: FormData): Promise<AffiliateActionResult> {
  await assertAdmin()
  const partnerId = parsePartnerId(field(formData, "partnerId"))
  const campaignName = field(formData, "campaignName")
  const targetPath = field(formData, "targetPath") || "/"
  if (!partnerId || !campaignName || campaignName.length > 120) return { ok: false, message: "Enter a valid campaign name." }
  if (!targetPath.startsWith("/") || targetPath.startsWith("//") || targetPath.includes("\\") || targetPath.length > 500) return { ok: false, message: "Target must be a local website path." }
  const [partner] = await db.select({ id: affiliatePartners.id }).from(affiliatePartners).where(eq(affiliatePartners.id, partnerId)).limit(1)
  if (!partner) return { ok: false, message: "Partner not found." }
  const slug = campaignName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 44) || "campaign"
  const linkCode = `${slug}-${randomBytes(4).toString("hex")}`
  const [link] = await db.insert(affiliateLinks).values({
    partnerId, linkCode, campaignName, targetPath, active: true, isPrimary: false, createdBy: ADMIN_ACTOR(),
  }).returning({ id: affiliateLinks.id })
  await db.insert(affiliateAuditLogs).values({
    actorType: "admin", actorIdentifier: ADMIN_ACTOR(), subjectPartnerId: partnerId,
    action: "affiliate_link_created", entityType: "link", entityId: link.id,
    details: auditDetails({ linkCode, campaignName, targetPath }),
  })
  revalidatePath(AFFILIATE_ADMIN_PATH)
  revalidatePath("/affiliate")
  return { ok: true, message: "Campaign link created." }
}

export async function setAffiliateLinkActive(linkIdValue: string, active: boolean): Promise<AffiliateActionResult> {
  await assertAdmin()
  const linkId = parsePartnerId(linkIdValue)
  if (!linkId || typeof active !== "boolean") return { ok: false, message: "Invalid link." }
  const [link] = await db.select({ id: affiliateLinks.id, partnerId: affiliateLinks.partnerId, isPrimary: affiliateLinks.isPrimary })
    .from(affiliateLinks).where(eq(affiliateLinks.id, linkId)).limit(1)
  if (!link) return { ok: false, message: "Link not found." }
  await db.update(affiliateLinks).set({ active }).where(eq(affiliateLinks.id, linkId))
  await db.insert(affiliateAuditLogs).values({
    actorType: "admin", actorIdentifier: ADMIN_ACTOR(), subjectPartnerId: link.partnerId,
    action: active ? "affiliate_link_enabled" : "affiliate_link_disabled", entityType: "link", entityId: linkId,
  })
  revalidatePath(AFFILIATE_ADMIN_PATH)
  return { ok: true, message: active ? "Link enabled." : "Link disabled." }
}

export async function payAffiliateCommissions(formData: FormData): Promise<AffiliateActionResult> {
  await assertAdmin()
  const ids = [...new Set(field(formData, "commissionIds").split(",").map(Number))]
  const paymentMethod = field(formData, "paymentMethod")
  const transactionReference = field(formData, "transactionReference")
  const note = field(formData, "note")
  if (ids.length === 0 || ids.length > 100 || ids.some((id) => !Number.isSafeInteger(id) || id < 1)) return { ok: false, message: "Select up to 100 approved commissions." }
  if (!paymentMethod || paymentMethod.length > 60 || transactionReference.length > 120 || note.length > 500) return { ok: false, message: "Check payment details and keep notes within the listed limits." }

  try {
    await db.transaction(async (tx) => {
      const rows = await tx.select({
        id: affiliateCommissions.id,
        partnerId: affiliateCommissions.partnerId,
        amount: affiliateCommissions.commissionAmountVnd,
        status: affiliateCommissions.status,
      }).from(affiliateCommissions).where(inArray(affiliateCommissions.id, ids)).for("update")
      if (rows.length !== ids.length || rows.some((row) => row.status !== "approved")) throw new Error("COMMISSIONS_NOT_APPROVED")
      const partnerIds = new Set(rows.map((row) => row.partnerId))
      if (partnerIds.size !== 1) throw new Error("MULTIPLE_PARTNERS")
      const amountVnd = rows.reduce((total, row) => total + Number(row.amount), 0)
      if (!Number.isSafeInteger(amountVnd) || amountVnd < 1) throw new Error("INVALID_PAYOUT_AMOUNT")
      const partnerId = rows[0].partnerId
      const paidAt = new Date()
      const [payout] = await tx.insert(affiliatePayouts).values({
        partnerId,
        amountVnd,
        status: "paid",
        paymentMethod,
        transactionReference: transactionReference || null,
        note: note || null,
        createdBy: ADMIN_ACTOR(),
        paidAt,
      }).returning({ id: affiliatePayouts.id })
      await tx.update(affiliateCommissions).set({ status: "paid", payoutId: payout.id, paidAt, updatedAt: paidAt })
        .where(and(inArray(affiliateCommissions.id, ids), eq(affiliateCommissions.status, "approved")))
      await tx.insert(affiliateCommissionEvents).values(rows.map((row) => ({
        commissionId: row.id,
        previousStatus: "approved" as const,
        nextStatus: "paid" as const,
        actorType: "admin" as const,
        actorIdentifier: ADMIN_ACTOR(),
        note: note || "Included in affiliate payout.",
        details: { payoutId: payout.id, paymentMethod, transactionReference: transactionReference || null },
      })))
      await tx.insert(affiliateAuditLogs).values({
        actorType: "admin", actorIdentifier: ADMIN_ACTOR(), subjectPartnerId: partnerId,
        action: "affiliate_payout_recorded", entityType: "payout", entityId: payout.id,
        details: auditDetails({ commissionIds: ids, amountVnd, paymentMethod, transactionReference: transactionReference || null }),
      })
    })
  } catch (error) {
    if (error instanceof Error && error.message === "COMMISSIONS_NOT_APPROVED") return { ok: false, message: "Only approved, unpaid commissions can be paid." }
    if (error instanceof Error && error.message === "MULTIPLE_PARTNERS") return { ok: false, message: "Create a separate payout for each partner." }
    if (error instanceof Error && error.message === "INVALID_PAYOUT_AMOUNT") return { ok: false, message: "The payout total is invalid." }
    throw error
  }
  revalidatePath(AFFILIATE_ADMIN_PATH)
  revalidatePath("/affiliate")
  return { ok: true, message: "Payout recorded and selected commissions marked paid." }
}

export async function getAffiliatePayoutDetails(partnerIdValue: string) {
  await assertAdmin()
  const partnerId = parsePartnerId(partnerIdValue)
  if (!partnerId) return null
  const [row] = await db.select({ encrypted: affiliatePartners.payoutDetailsEncrypted })
    .from(affiliatePartners).where(eq(affiliatePartners.id, partnerId)).limit(1)
  if (!row?.encrypted) return null
  try {
    const parsed = JSON.parse(decryptAffiliatePayoutDetails(row.encrypted, partnerId)) as Record<string, unknown>
    return {
      recipientName: typeof parsed.recipientName === "string" ? parsed.recipientName : "",
      bankName: typeof parsed.bankName === "string" ? parsed.bankName : "",
      accountNumber: typeof parsed.accountNumber === "string" ? parsed.accountNumber : "",
      paymentMethod: typeof parsed.paymentMethod === "string" ? parsed.paymentMethod : "",
    }
  } catch {
    return null
  }
}
