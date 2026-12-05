import { afterEach, describe, expect, it, vi } from "vitest"
import {
  decryptAffiliatePayoutDetails,
  encryptAffiliatePayoutDetails,
  hashAffiliatePassword,
  hashAffiliateVisitor,
  hashOpaqueToken,
  signAffiliateReferralCookie,
  verifyAffiliatePassword,
  verifyAffiliateReferralCookie,
} from "./affiliate-security"

afterEach(() => vi.unstubAllEnvs())

describe("affiliate security helpers", () => {
  it("hashes one-time tokens without retaining the original value", () => {
    expect(hashOpaqueToken("secret-token")).toMatch(/^[a-f0-9]{64}$/)
    expect(hashOpaqueToken("secret-token")).not.toBe("secret-token")
  })

  it("validates an affiliate referral cookie and rejects tampering or expiry", () => {
    vi.stubEnv("ADMIN_SECRET", "a-long-test-admin-secret-that-is-at-least-32-characters")
    const cookie = signAffiliateReferralCookie(8, 15, 2_000)!
    expect(verifyAffiliateReferralCookie(cookie, 1_999)).toEqual({ partnerId: 8, linkId: 15, expiresAt: 2_000 })
    expect(verifyAffiliateReferralCookie(`${cookie}x`, 1_999)).toBeNull()
    expect(verifyAffiliateReferralCookie(cookie, 2_000)).toBeNull()
  })

  it("hashes the same visitor identifiers consistently without storing an IP", () => {
    vi.stubEnv("ADMIN_SECRET", "a-long-test-admin-secret-that-is-at-least-32-characters")
    const first = hashAffiliateVisitor("192.0.2.1", "Browser/1.0")
    expect(first).toMatch(/^[a-f0-9]{64}$/)
    expect(hashAffiliateVisitor("192.0.2.1", "Browser/1.0")).toBe(first)
    expect(hashAffiliateVisitor("192.0.2.2", "Browser/1.0")).not.toBe(first)
  })

  it("uses salted password hashes and verifies only the matching password", async () => {
    const hash = await hashAffiliatePassword("correct horse battery staple")
    expect(hash).toMatch(/^scrypt\$/)
    expect(await verifyAffiliatePassword("correct horse battery staple", hash)).toBe(true)
    expect(await verifyAffiliatePassword("not the password", hash)).toBe(false)
    expect(await verifyAffiliatePassword("anything", "invalid")).toBe(false)
  })

  it("encrypts payout details with partner-bound authenticated encryption", () => {
    vi.stubEnv("KAKAO_TOKEN_ENCRYPTION_KEY", "a-long-test-encryption-secret-that-is-at-least-32-characters")
    const encrypted = encryptAffiliatePayoutDetails(JSON.stringify({ bank: "Example", account: "123456" }), 7)
    expect(decryptAffiliatePayoutDetails(encrypted, 7)).toBe(JSON.stringify({ bank: "Example", account: "123456" }))
    expect(() => decryptAffiliatePayoutDetails(encrypted, 8)).toThrow()
  })
})
