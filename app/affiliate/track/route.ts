import { and, eq } from "drizzle-orm"
import { NextResponse, type NextRequest } from "next/server"
import { db } from "@/lib/db"
import { affiliateLinks, affiliatePartners, affiliateSettings, affiliateClicks } from "@/lib/db/schema"
import { AFFILIATE_REFERRAL_COOKIE, getAffiliateCookieOptions } from "@/lib/affiliate-tracking"
import { hashAffiliateVisitor, signAffiliateReferralCookie } from "@/lib/affiliate-security"
import { clientIpFromHeaders } from "@/lib/client-ip"
import { consumeRateLimit } from "@/lib/rate-limit"

function safeReturnPath(value: string | null, requestUrl: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return new URL("/", requestUrl)
  const destination = new URL(value, requestUrl)
  if (destination.origin !== new URL(requestUrl).origin) return new URL("/", requestUrl)
  destination.searchParams.delete("ref")
  destination.searchParams.delete("campaign")
  return destination
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const referralCode = searchParams.get("ref")?.trim().toUpperCase() ?? ""
  const campaignCode = searchParams.get("campaign")?.trim().toLowerCase() ?? ""
  const destination = safeReturnPath(searchParams.get("returnTo"), request.url)
  if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(referralCode)) return NextResponse.redirect(destination)

  const [partner] = await db.select({ id: affiliatePartners.id })
    .from(affiliatePartners)
    .where(and(eq(affiliatePartners.affiliateCode, referralCode), eq(affiliatePartners.status, "active")))
    .limit(1)
  if (!partner) return NextResponse.redirect(destination)

  const [link] = await db.select({ id: affiliateLinks.id, targetPath: affiliateLinks.targetPath })
    .from(affiliateLinks)
    .where(and(
      eq(affiliateLinks.partnerId, partner.id),
      eq(affiliateLinks.active, true),
      campaignCode ? eq(affiliateLinks.linkCode, campaignCode) : eq(affiliateLinks.isPrimary, true),
    ))
    .limit(1)
  if (!link) return NextResponse.redirect(destination)

  const agent = request.headers.get("user-agent") ?? ""
  const isBot = /bot|crawler|spider|preview|headless/i.test(agent)
  if (isBot) return NextResponse.redirect(destination)
  const visitorIp = clientIpFromHeaders(request.headers)
  const clickAllowed = visitorIp !== "unknown" && await consumeRateLimit("affiliate-click", visitorIp, 120, 15 * 60 * 1000)
  const visitorHash = visitorIp === "unknown" ? null : hashAffiliateVisitor(visitorIp, agent)
  if (visitorHash && clickAllowed) {
    let referrerOrigin: string | null = null
    try {
      const referrer = request.headers.get("referer")
      referrerOrigin = referrer ? new URL(referrer).origin : null
    } catch {
      referrerOrigin = null
    }
    await db.insert(affiliateClicks).values({ partnerId: partner.id, linkId: link.id, visitorHash, referrerOrigin })
  }

  const [settings] = await db.select({ attributionDays: affiliateSettings.attributionDays }).from(affiliateSettings).limit(1)
  const attributionDays = Math.min(365, Math.max(1, settings?.attributionDays ?? 30))
  const expiresAt = Date.now() + attributionDays * 24 * 60 * 60 * 1000
  const signedCookie = signAffiliateReferralCookie(partner.id, link.id, expiresAt)
  if (signedCookie) {
    const response = NextResponse.redirect(destination)
    response.cookies.set(AFFILIATE_REFERRAL_COOKIE, signedCookie, {
      ...getAffiliateCookieOptions(request.headers.get("x-forwarded-host") ?? request.headers.get("host"), request.headers.get("x-forwarded-proto")),
      httpOnly: true,
      path: "/",
      maxAge: attributionDays * 24 * 60 * 60,
    })
    return response
  }

  return NextResponse.redirect(destination)
}
