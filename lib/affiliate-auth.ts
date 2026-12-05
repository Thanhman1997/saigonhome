import "server-only"
import { and, eq, gt, isNull } from "drizzle-orm"
import { cookies } from "next/headers"
import { db } from "@/lib/db"
import { affiliatePartners, affiliateSessions } from "@/lib/db/schema"
import { createOpaqueToken, hashOpaqueToken } from "@/lib/affiliate-security"
import { getAdminSessionCookieOptions } from "@/lib/admin-auth"

export const AFFILIATE_SESSION_COOKIE = "lw_affiliate_session"
export const AFFILIATE_SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60

export type AffiliatePartnerSession = {
  id: number
  name: string
  email: string
  affiliateCode: string
  status: "active"
}

export async function createAffiliateSession(partnerId: number) {
  const token = createOpaqueToken()
  const expiresAt = new Date(Date.now() + AFFILIATE_SESSION_MAX_AGE_SECONDS * 1000)
  await db.insert(affiliateSessions).values({ partnerId, tokenHash: hashOpaqueToken(token), expiresAt })
  await db.update(affiliatePartners).set({ lastLoginAt: new Date() }).where(eq(affiliatePartners.id, partnerId))
  const cookieStore = await cookies()
  cookieStore.set(AFFILIATE_SESSION_COOKIE, token, {
    httpOnly: true,
    path: "/",
    maxAge: AFFILIATE_SESSION_MAX_AGE_SECONDS,
    ...(await getAdminSessionCookieOptions()),
  })
}

export async function getAffiliatePartnerSession(): Promise<AffiliatePartnerSession | null> {
  const token = (await cookies()).get(AFFILIATE_SESSION_COOKIE)?.value
  if (!token || token.length > 128) return null
  const [row] = await db
    .select({
      id: affiliatePartners.id,
      name: affiliatePartners.name,
      email: affiliatePartners.email,
      affiliateCode: affiliatePartners.affiliateCode,
      status: affiliatePartners.status,
    })
    .from(affiliateSessions)
    .innerJoin(affiliatePartners, eq(affiliateSessions.partnerId, affiliatePartners.id))
    .where(and(
      eq(affiliateSessions.tokenHash, hashOpaqueToken(token)),
      isNull(affiliateSessions.revokedAt),
      gt(affiliateSessions.expiresAt, new Date()),
      eq(affiliatePartners.status, "active"),
      eq(affiliatePartners.role, "AFFILIATE_PARTNER"),
    ))
    .limit(1)
  return row ? { ...row, status: "active" } : null
}

export async function requireAffiliatePartner() {
  const partner = await getAffiliatePartnerSession()
  if (!partner) throw new Error("Unauthorized")
  return partner
}

export async function clearAffiliateSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(AFFILIATE_SESSION_COOKIE)?.value
  if (token && token.length <= 128) {
    await db.update(affiliateSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(affiliateSessions.tokenHash, hashOpaqueToken(token)), isNull(affiliateSessions.revokedAt)))
  }
  cookieStore.delete(AFFILIATE_SESSION_COOKIE)
}
