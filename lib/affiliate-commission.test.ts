import { describe, expect, it } from "vitest"
import { calculateAffiliateCommission } from "./affiliate-commission"

describe("affiliate commission calculation", () => {
  it("calculates commission from the final booking total after discounts", () => {
    expect(calculateAffiliateCommission(950_000, 12.5)).toBe(118_750)
  })

  it("rounds fractional VND to the nearest whole đồng", () => {
    expect(calculateAffiliateCommission(101, 50)).toBe(51)
  })

  it("accepts zero values and the maximum configured rate", () => {
    expect(calculateAffiliateCommission(0, 10)).toBe(0)
    expect(calculateAffiliateCommission(200_000, 100)).toBe(200_000)
  })

  it("rejects invalid values instead of silently creating a commission", () => {
    expect(() => calculateAffiliateCommission(-1, 10)).toThrow(RangeError)
    expect(() => calculateAffiliateCommission(Number.MAX_SAFE_INTEGER + 1, 10)).toThrow(RangeError)
    expect(() => calculateAffiliateCommission(10_000, 101)).toThrow(RangeError)
    expect(() => calculateAffiliateCommission(10_000, Number.NaN)).toThrow(RangeError)
  })
})
