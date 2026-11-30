"use server"

import { and, eq, gt, isNull } from "drizzle-orm"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import {
  affiliateAuditLogs,
  affiliateAuthTokens,
  affiliateLinks,
  affiliatePartners,
  affiliateSessions,
  affiliateSettings,
} from "@/lib/db/schema"
import { createAffiliateSession, clearAffiliateSession, requireAffiliatePartner } from "@/lib/affiliate-auth"
import {
  createOpaqueToken,
  encryptAffiliatePayoutDetails,
  hashAffiliatePassword,
  hashOpaqueToken,
  verifyAffiliatePassword,
} from "@/lib/affiliate-security"
import { getClientIp, consumeRateLimit } from "@/lib/rate-limit"
import { escapeHtml } from "@/lib/security"
import { sendTransactionalEmail } from "@/lib/transactional-email"
import { getEmailSiteUrl } from "@/lib/site-url"

const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_LIMIT_PER_IP = 10
const LOGIN_LIMIT_PER_EMAIL = 5

type AuthActionState = { error?: string; success?: string }

function formValue(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim()
}

function authUrl(path: string, token: string) {
  const url = new URL(path, getEmailSiteUrl())
  url.searchParams.set("token", token)
  return url.href
}

export async function loginAffiliate(_previous: AuthActionState | undefined, formData: FormData): Promise<AuthActionState> {
  const email = formValue(formData, "email").toLowerCase()
  const password = String(formData.get("password") ?? "")
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || password.length > 128) {
    return { error: "Email or password is incorrect." }
  }

  const ip = await getClientIp()
  const [ipAllowed, emailAllowed] = await Promise.all([
    consumeRateLimit("affiliate-login-ip", ip, LOGIN_LIMIT_PER_IP, LOGIN_WINDOW_MS),
    consumeRateLimit("affiliate-login-email", email, LOGIN_LIMIT_PER_EMAIL, LOGIN_WINDOW_MS),
  ])
  if (!ipAllowed || !emailAllowed) return { error: "Too many login attempts. Try again later." }

  const [partner] = await db.select({ id: affiliatePartners.id, passwordHash: affiliatePartners.passwordHash, status: affiliatePartners.status })
    .from(affiliatePartners).where(eq(affiliatePartners.email, email)).limit(1)
  if (!partner || partner.status !== "active" || !await verifyAffiliatePassword(password, partner.passwordHash)) {
    return { error: "Email or password is incorrect." }
  }

  await createAffiliateSession(partner.id)
  redirect("/affiliate/dashboard")
}

export async function logoutAffiliate() {
  await clearAffiliateSession()
  redirect("/affiliate/login")
}

export async function acceptAffiliateInvitation(_previous: AuthActionState | undefined, formData: FormData): Promise<AuthActionState> {
  const token = formValue(formData, "token")
  const password = String(formData.get("password") ?? "")
  const confirmPassword = String(formData.get("confirmPassword") ?? "")
  if (!token || token.length > 128) return { error: "This invitation link is invalid or has expired." }
  if (password !== confirmPassword) return { error: "Passwords do not match." }
  if (password.length < 12 || password.length > 128) return { error: "Use a password between 12 and 128 characters." }
  const ip = await getClientIp()
  if (!await consumeRateLimit("affiliate-invite-accept-ip", ip, 10, LOGIN_WINDOW_MS)) return { error: "Too many attempts. Try again later." }
  const [validToken] = await db.select({ id: affiliateAuthTokens.id }).from(affiliateAuthTokens).where(and(
    eq(affiliateAuthTokens.tokenHash, hashOpaqueToken(token)), eq(affiliateAuthTokens.purpose, "invite"),
    isNull(affiliateAuthTokens.usedAt), gt(affiliateAuthTokens.expiresAt, new Date()),
  )).limit(1)
  if (!validToken) return { error: "This invitation link is invalid or has expired." }

  const passwordHash = await hashAffiliatePassword(password)
  try {
    const partnerId = await db.transaction(async (tx) => {
      const [authToken] = await tx.select({ id: affiliateAuthTokens.id, partnerId: affiliateAuthTokens.partnerId })
        .from(affiliateAuthTokens).where(and(
          eq(affiliateAuthTokens.tokenHash, hashOpaqueToken(token)),
          eq(affiliateAuthTokens.purpose, "invite"),
          isNull(affiliateAuthTokens.usedAt),
          gt(affiliateAuthTokens.expiresAt, new Date()),
        )).for("update").limit(1)
      if (!authToken) throw new Error("INVITE_INVALID")
      const [partner] = await tx.select({ id: affiliatePartners.id, status: affiliatePartners.status, passwordHash: affiliatePartners.passwordHash })
        .from(affiliatePartners).where(eq(affiliatePartners.id, authToken.partnerId)).for("update").limit(1)
      if (!partner || partner.status !== "pending_invite" || partner.passwordHash) throw new Error("INVITE_INVALID")
      const acceptedAt = new Date()
      await tx.update(affiliateAuthTokens).set({ usedAt: acceptedAt }).where(eq(affiliateAuthTokens.id, authToken.id))
      await tx.update(affiliatePartners).set({ passwordHash, status: "active", joinedAt: acceptedAt, updatedAt: acceptedAt })
        .where(eq(affiliatePartners.id, partner.id))
      await tx.insert(affiliateAuditLogs).values({
        actorType: "partner", actorIdentifier: String(partner.id), subjectPartnerId: partner.id,
        action: "partner_invitation_accepted", entityType: "partner", entityId: partner.id,
      })
      return partner.id
    })
    await createAffiliateSession(partnerId)
    redirect("/affiliate/dashboard")
  } catch (error) {
    if (error instanceof Error && error.message === "INVITE_INVALID") return { error: "This invitation link is invalid or has expired." }
    throw error
  }
}

export async function requestAffiliatePasswordReset(_previous: AuthActionState | undefined, formData: FormData): Promise<AuthActionState> {
  const email = formValue(formData, "email").toLowerCase()
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: "If an active account matches that email, a password reset link will be sent." }
  }
  const ip = await getClientIp()
  const [ipAllowed, emailAllowed] = await Promise.all([
    consumeRateLimit("affiliate-reset-ip", ip, 5, LOGIN_WINDOW_MS),
    consumeRateLimit("affiliate-reset-email", email, 3, LOGIN_WINDOW_MS),
  ])
  if (!ipAllowed || !emailAllowed) return { success: "If an active account matches that email, a password reset link will be sent." }

  const [partner] = await db.select({ id: affiliatePartners.id, name: affiliatePartners.name, email: affiliatePartners.email })
    .from(affiliatePartners).where(and(eq(affiliatePartners.email, email), eq(affiliatePartners.status, "active"))).limit(1)
  if (partner) {
    const rawToken = createOpaqueToken()
    await db.transaction(async (tx) => {
      await tx.update(affiliateAuthTokens).set({ usedAt: new Date() }).where(and(
        eq(affiliateAuthTokens.partnerId, partner.id), eq(affiliateAuthTokens.purpose, "password_reset"), isNull(affiliateAuthTokens.usedAt),
      ))
      await tx.insert(affiliateAuthTokens).values({
        partnerId: partner.id,
        purpose: "password_reset",
        tokenHash: hashOpaqueToken(rawToken),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      })
      await tx.insert(affiliateAuditLogs).values({
        actorType: "system", actorIdentifier: "affiliate-password-reset", subjectPartnerId: partner.id,
        action: "partner_password_reset_requested", entityType: "partner", entityId: partner.id,
      })
    })
    const url = authUrl("/affiliate/reset-password", rawToken)
    await sendTransactionalEmail({
      to: partner.email,
      subject: "Reset your Lotus Wellness affiliate password",
      text: `Hello ${partner.name},\n\nUse this one-time password reset link within one hour:\n${url}\n\nIf you did not request this, you can ignore this email.`,
      idempotencyKey: `affiliate-password-reset-${hashOpaqueToken(rawToken)}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#26362f"><p style="font-size:12px;letter-spacing:2px">LOTUS WELLNESS</p><h1>Password reset</h1><p>Hello ${escapeHtml(partner.name)},</p><p>Use this one-time link within one hour to reset your password.</p><p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 18px;background:#496653;color:#fff;text-decoration:none;border-radius:6px">Reset password</a></p><p style="font-size:13px;color:#66716a">If you did not request this, you can ignore this email.</p></div>`,
    }).catch(() => false)
  }
  return { success: "If an active account matches that email, a password reset link will be sent." }
}

export async function resetAffiliatePassword(_previous: AuthActionState | undefined, formData: FormData): Promise<AuthActionState> {
  const token = formValue(formData, "token")
  const password = String(formData.get("password") ?? "")
  const confirmPassword = String(formData.get("confirmPassword") ?? "")
  if (!token || token.length > 128) return { error: "This reset link is invalid or has expired." }
  if (password !== confirmPassword) return { error: "Passwords do not match." }
  if (password.length < 12 || password.length > 128) return { error: "Use a password between 12 and 128 characters." }
  const ip = await getClientIp()
  if (!await consumeRateLimit("affiliate-password-reset-ip", ip, 10, LOGIN_WINDOW_MS)) return { error: "Too many attempts. Try again later." }
  const [validToken] = await db.select({ id: affiliateAuthTokens.id }).from(affiliateAuthTokens).where(and(
    eq(affiliateAuthTokens.tokenHash, hashOpaqueToken(token)), eq(affiliateAuthTokens.purpose, "password_reset"),
    isNull(affiliateAuthTokens.usedAt), gt(affiliateAuthTokens.expiresAt, new Date()),
  )).limit(1)
  if (!validToken) return { error: "This reset link is invalid or has expired." }
  const passwordHash = await hashAffiliatePassword(password)
  try {
    await db.transaction(async (tx) => {
      const [authToken] = await tx.select({ id: affiliateAuthTokens.id, partnerId: affiliateAuthTokens.partnerId })
        .from(affiliateAuthTokens).where(and(
          eq(affiliateAuthTokens.tokenHash, hashOpaqueToken(token)),
          eq(affiliateAuthTokens.purpose, "password_reset"),
          isNull(affiliateAuthTokens.usedAt),
          gt(affiliateAuthTokens.expiresAt, new Date()),
        )).for("update").limit(1)
      if (!authToken) throw new Error("RESET_INVALID")
      const [partner] = await tx.select({ id: affiliatePartners.id, status: affiliatePartners.status })
        .from(affiliatePartners).where(eq(affiliatePartners.id, authToken.partnerId)).for("update").limit(1)
      if (!partner || partner.status !== "active") throw new Error("RESET_INVALID")
      const resetAt = new Date()
      await tx.update(affiliateAuthTokens).set({ usedAt: resetAt }).where(eq(affiliateAuthTokens.id, authToken.id))
      await tx.update(affiliatePartners).set({ passwordHash, updatedAt: resetAt }).where(eq(affiliatePartners.id, partner.id))
      await tx.update(affiliateSessions).set({ revokedAt: resetAt }).where(and(
        eq(affiliateSessions.partnerId, partner.id), isNull(affiliateSessions.revokedAt),
      ))
      await tx.insert(affiliateAuditLogs).values({
        actorType: "partner", actorIdentifier: String(partner.id), subjectPartnerId: partner.id,
        action: "partner_password_reset_completed", entityType: "partner", entityId: partner.id,
      })
    })
    return { success: "Password updated. You can now sign in." }
  } catch (error) {
    if (error instanceof Error && error.message === "RESET_INVALID") return { error: "This reset link is invalid or has expired." }
    throw error
  }
}

export async function updateAffiliatePartnerProfile(_previous: AuthActionState | undefined, formData: FormData): Promise<AuthActionState> {
  const partner = await requireAffiliatePartner()
  const name = formValue(formData, "name")
  const phone = formValue(formData, "phone")
  const channel = formValue(formData, "channel")
  if (!name || name.length > 120 || phone.length > 40 || channel.length > 160) return { error: "Check your name, phone, and channel details." }
  await db.update(affiliatePartners).set({ name, phone: phone || null, channel: channel || null, updatedAt: new Date() })
    .where(and(eq(affiliatePartners.id, partner.id), eq(affiliatePartners.status, "active")))
  await db.insert(affiliateAuditLogs).values({
    actorType: "partner", actorIdentifier: String(partner.id), subjectPartnerId: partner.id,
    action: "partner_profile_updated", entityType: "partner", entityId: partner.id,
  })
  revalidatePath("/affiliate")
  return { success: "Profile updated." }
}

export async function updateAffiliatePayoutDetails(_previous: AuthActionState | undefined, formData: FormData): Promise<AuthActionState> {
  const partner = await requireAffiliatePartner()
  const recipientName = formValue(formData, "recipientName")
  const bankName = formValue(formData, "bankName")
  const accountNumber = formValue(formData, "accountNumber").replace(/\s+/g, "")
  const paymentMethod = formValue(formData, "paymentMethod")
  if (!recipientName || recipientName.length > 120 || bankName.length > 120 || accountNumber.length < 4 || accountNumber.length > 80 || paymentMethod.length > 60) {
    return { error: "Enter valid payout details. Account number must be 4–80 characters." }
  }
  const encrypted = encryptAffiliatePayoutDetails(JSON.stringify({ recipientName, bankName, accountNumber, paymentMethod }), partner.id)
  await db.update(affiliatePartners).set({ payoutDetailsEncrypted: encrypted, updatedAt: new Date() })
    .where(and(eq(affiliatePartners.id, partner.id), eq(affiliatePartners.status, "active")))
  await db.insert(affiliateAuditLogs).values({
    actorType: "partner", actorIdentifier: String(partner.id), subjectPartnerId: partner.id,
    action: "partner_payout_details_updated", entityType: "partner", entityId: partner.id,
  })
  revalidatePath("/affiliate")
  return { success: "Payout details saved securely." }
}

export async function createPartnerAffiliateLink(_previous: AuthActionState | undefined, formData: FormData): Promise<AuthActionState> {
  const partner = await requireAffiliatePartner()
  const campaignName = formValue(formData, "campaignName")
  const targetPath = formValue(formData, "targetPath") || "/"
  const [settings] = await db.select({ enabled: affiliateSettings.partnerLinkCreationEnabled }).from(affiliateSettings).where(eq(affiliateSettings.id, 1)).limit(1)
  if (!settings?.enabled) return { error: "Campaign links are currently managed by Lotus Wellness." }
  if (!campaignName || campaignName.length > 120 || !targetPath.startsWith("/") || targetPath.startsWith("//") || targetPath.includes("\\") || targetPath.length > 500) {
    return { error: "Enter a campaign name and a valid local website path." }
  }
  const slug = campaignName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 44) || "campaign"
  const linkCode = `${slug}-${createOpaqueToken().slice(0, 8).toLowerCase()}`
  const [link] = await db.insert(affiliateLinks).values({
    partnerId: partner.id, linkCode, campaignName, targetPath, active: true, isPrimary: false, createdBy: `partner:${partner.id}`,
  }).returning({ id: affiliateLinks.id })
  await db.insert(affiliateAuditLogs).values({
    actorType: "partner", actorIdentifier: String(partner.id), subjectPartnerId: partner.id,
    action: "partner_campaign_link_created", entityType: "link", entityId: link.id,
    details: { campaignName, targetPath },
  })
  revalidatePath("/affiliate")
  return { success: "Campaign link created." }
}

