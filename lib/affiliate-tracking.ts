export const AFFILIATE_REFERRAL_COOKIE = "lw_affiliate_referral"

export function getAffiliateCookieOptions(host: string | null, forwardedProto: string | null) {
  const secure = forwardedProto === "https" || process.env.NODE_ENV === "production"
  const embeddedPreview = /vusercontent\.net|vercel\.app/i.test(host ?? "")
  return secure && embeddedPreview
    ? { secure: true as const, sameSite: "none" as const }
    : { secure, sameSite: "lax" as const }
}
