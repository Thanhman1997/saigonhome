import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto"

const PASSWORD_KEY_LENGTH = 64
const PASSWORD_N = 16_384
const PASSWORD_R = 8
const PASSWORD_P = 1
const encoder = new TextEncoder()

export function createOpaqueToken() {
  return randomBytes(32).toString("base64url")
}

export function hashOpaqueToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

function derivePassword(password: string, salt: Buffer, N = PASSWORD_N, r = PASSWORD_R, p = PASSWORD_P) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, PASSWORD_KEY_LENGTH, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error)
      else resolve(key as Buffer)
    })
  })
}

export async function hashAffiliatePassword(password: string) {
  if (password.length < 12 || password.length > 128) throw new Error("Password must be 12 to 128 characters long.")
  const salt = randomBytes(16)
  const hash = await derivePassword(password, salt)
  return `scrypt$${PASSWORD_N}$${PASSWORD_R}$${PASSWORD_P}$${salt.toString("base64url")}$${hash.toString("base64url")}`
}

export async function verifyAffiliatePassword(password: string, storedHash: string | null | undefined) {
  if (!storedHash || password.length > 128) return false
  const [algorithm, nRaw, rRaw, pRaw, saltRaw, hashRaw, extra] = storedHash.split("$")
  if (algorithm !== "scrypt" || !nRaw || !rRaw || !pRaw || !saltRaw || !hashRaw || extra !== undefined) return false
  const N = Number(nRaw)
  const r = Number(rRaw)
  const p = Number(pRaw)
  if (N !== PASSWORD_N || r !== PASSWORD_R || p !== PASSWORD_P) return false
  try {
    const salt = Buffer.from(saltRaw, "base64url")
    const expected = Buffer.from(hashRaw, "base64url")
    if (salt.length < 16 || expected.length !== PASSWORD_KEY_LENGTH) return false
    const actual = await derivePassword(password, salt, N, r, p)
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

function getSigningSecret() {
  const secret = process.env.ADMIN_SECRET
  return secret && secret.length >= 32 ? secret : null
}

export function signAffiliateReferralCookie(partnerId: number, linkId: number, expiresAt: number) {
  const secret = getSigningSecret()
  if (!secret || !Number.isSafeInteger(partnerId) || !Number.isSafeInteger(linkId) || !Number.isSafeInteger(expiresAt)) return null
  const payload = `${partnerId}.${linkId}.${expiresAt}`
  const signature = createHmac("sha256", secret).update(payload).digest("base64url")
  return `${payload}.${signature}`
}

export function verifyAffiliateReferralCookie(value: string | null | undefined, now = Date.now()) {
  const secret = getSigningSecret()
  if (!secret || !value || value.length > 256) return null
  const [partnerRaw, linkRaw, expiresRaw, signature, extra] = value.split(".")
  if (!partnerRaw || !linkRaw || !expiresRaw || !signature || extra !== undefined) return null
  const partnerId = Number(partnerRaw)
  const linkId = Number(linkRaw)
  const expiresAt = Number(expiresRaw)
  if (!Number.isSafeInteger(partnerId) || partnerId < 1 || !Number.isSafeInteger(linkId) || linkId < 1 || !Number.isSafeInteger(expiresAt) || expiresAt <= now) return null
  const expected = createHmac("sha256", secret).update(`${partnerRaw}.${linkRaw}.${expiresRaw}`).digest()
  let provided: Buffer
  try {
    provided = Buffer.from(signature, "base64url")
  } catch {
    return null
  }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null
  return { partnerId, linkId, expiresAt }
}

export function hashAffiliateVisitor(ip: string, userAgent: string) {
  const secret = getSigningSecret()
  if (!secret) return null
  const coarseAgent = userAgent.slice(0, 180).toLowerCase()
  return createHmac("sha256", secret).update(`${ip}\n${coarseAgent}`).digest("hex")
}

function payoutEncryptionKey() {
  const secret = process.env.KAKAO_TOKEN_ENCRYPTION_KEY
  if (!secret || secret.length < 32) throw new Error("Payout information encryption is not configured.")
  return createHash("sha256").update(secret).digest()
}

export function encryptAffiliatePayoutDetails(value: string, partnerId: number) {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", payoutEncryptionKey(), iv)
  cipher.setAAD(encoder.encode(`lotus-affiliate-payout:${partnerId}`))
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  return [iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".")
}

export function decryptAffiliatePayoutDetails(value: string, partnerId: number) {
  const [ivPart, tagPart, ciphertextPart, extra] = value.split(".")
  if (!ivPart || !tagPart || !ciphertextPart || extra !== undefined) throw new Error("Stored payout information is invalid.")
  const decipher = createDecipheriv("aes-256-gcm", payoutEncryptionKey(), Buffer.from(ivPart, "base64url"))
  decipher.setAAD(encoder.encode(`lotus-affiliate-payout:${partnerId}`))
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(ciphertextPart, "base64url")), decipher.final()]).toString("utf8")
}
