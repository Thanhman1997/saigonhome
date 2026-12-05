export function calculateAffiliateCommission(baseAmountVnd: number, commissionRate: number) {
  if (!Number.isSafeInteger(baseAmountVnd) || baseAmountVnd < 0) throw new RangeError("Commission base must be a non-negative safe integer.")
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) throw new RangeError("Commission rate must be between 0 and 100%.")
  const amount = Math.round(baseAmountVnd * commissionRate / 100)
  if (!Number.isSafeInteger(amount)) throw new RangeError("Commission amount exceeds the supported integer range.")
  return amount
}
