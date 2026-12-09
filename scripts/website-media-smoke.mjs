import assert from "node:assert/strict"
import { createHash, createHmac, randomBytes } from "node:crypto"
import sharp from "sharp"

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "")
  assert.equal(database.hostname, "ep-sparkling-fire-aw5mqsjz.c-12.us-east-1.aws.neon.tech", "test requires isolated staging database")
  assert.notEqual(process.env.VERCEL_ENV, "production", "test must not run in production")
  const base = `http://localhost:${process.env.DEV_PORT || 3000}`
  const endpoint = "/api/admin/media/upload"
  const payload = `${Date.now()}.${randomBytes(16).toString("hex")}`
  const key = `lotus-wellness-admin-session:${process.env.ADMIN_SECRET}:${process.env.ADMIN_EMAIL.trim().toLowerCase()}`
  const cookie = `lw_admin_session=${payload}.${createHmac("sha256", key).update(payload).digest("hex")}`
  const auth = { cookie, origin: base }
  let response = await fetch(base + endpoint, { method: "POST", headers: { origin: base }, body: "{}" })
  assert.equal(response.status, 401, "unauthenticated upload denied")
  response = await fetch(base + endpoint, { method: "POST", headers: { cookie, origin: "https://untrusted.example" }, body: "{}" })
  assert.equal(response.status, 403, "cross-origin upload denied")
  const image = await sharp(randomBytes(700 * 600 * 3), { raw: { width: 700, height: 600, channels: 3 } }).png().toBuffer()
  const chunkSize = 1024 * 1024
  assert(image.length > chunkSize)
  const sha256 = createHash("sha256").update(image).digest("hex")
  response = await fetch(base + endpoint, { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify({ name: "website-media-staging-test.png", type: "image/png", size: image.length, sha256 }) })
  assert.equal(response.status, 201, `create upload: ${response.status} ${await response.clone().text()}`)
  const { id } = await response.json()
  response = await fetch(`${base}/api/image?id=${id}`)
  assert.equal(response.status, 404, "unfinished upload must remain private")
  const chunkUrl = `${base}${endpoint}?id=${id}&index=0`
  const chunk = image.subarray(0, chunkSize)
  response = await fetch(chunkUrl, { method: "PUT", headers: auth, body: chunk })
  assert.equal(response.status, 200, "upload first chunk")
  response = await fetch(chunkUrl, { method: "PUT", headers: auth, body: chunk })
  assert.equal(response.status, 200, "identical retry")
  const different = Buffer.from(chunk)
  different[0] ^= 1
  response = await fetch(chunkUrl, { method: "PUT", headers: auth, body: different })
  assert.equal(response.status, 409, "conflicting retry rejected")
  response = await fetch(`${base}${endpoint}?id=${id}`, { method: "PATCH", headers: auth })
  assert.equal(response.status, 400, "incomplete image rejected")
  response = await fetch(`${base}${endpoint}?id=${id}&index=1`, { method: "PUT", headers: auth, body: image.subarray(chunkSize) })
  assert.equal(response.status, 200, "upload second chunk")
  response = await fetch(`${base}${endpoint}?id=${id}`, { method: "PATCH", headers: auth })
  assert.equal(response.status, 200, `finalize upload: ${response.status} ${await response.clone().text()}`)
  response = await fetch(`${base}/api/image?id=${id}`)
  assert.equal(response.status, 200, "public image")
  assert.equal(response.headers.get("content-type"), "image/png")
  assert.equal(response.headers.get("x-content-type-options"), "nosniff")
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), image, "original image bytes")
  response = await fetch(`${base}/api/image?id=${id}`, { headers: { "if-none-match": `"${sha256}"` } })
  assert.equal(response.status, 304, "ETag revalidation")
  response = await fetch(`${base}${endpoint}?id=${id}`, { method: "DELETE", headers: auth })
  assert.equal(response.status, 409, "published image cannot be cancelled")
  response = await fetch(`${base}/api/admin/media?search=website-media-staging-test`, { headers: { cookie } })
  assert.equal(response.status, 200, "admin image library")
  assert((await response.json()).files.some((file) => file.url === `/api/image?id=${id}`))
  console.log("Website image staging checks passed: auth, origin, private drafts, chunks, retries, validation, public bytes, ETag and library.")
}

main().catch((error) => { console.error("Website image staging check failed:", error.message); process.exitCode = 1 })
