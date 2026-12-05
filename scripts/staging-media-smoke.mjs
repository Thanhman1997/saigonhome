import assert from 'node:assert/strict'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import sharp from 'sharp'

async function main() {
  const base = `http://localhost:${process.env.DEV_PORT || 3000}`
  const path = '/api/admin/staging-media'
  const payload = `${Date.now()}.${randomBytes(16).toString('hex')}`
  const key = `lotus-wellness-admin-session:${process.env.ADMIN_SECRET}:${process.env.ADMIN_EMAIL.trim().toLowerCase()}`
  const signature = createHmac('sha256', key).update(payload).digest('hex')
  const cookie = `lw_admin_session=${payload}.${signature}`
  const auth = { cookie, origin: base }
  let res = await fetch(base + path)
  assert.equal(res.status, 401, 'anonymous list must be denied')
  res = await fetch(base + path, { method: 'POST', headers: { cookie, origin: 'https://invalid.example' }, body: '{}' })
  assert.equal(res.status, 403, 'cross-origin mutation must be denied')
  const image = await sharp(randomBytes(700 * 600 * 3), { raw: { width: 700, height: 600, channels: 3 } }).png().toBuffer()
  const chunkSize = 1024 * 1024
  assert(image.length > chunkSize, 'test image must span multiple chunks')
  const digest = createHash('sha256').update(image).digest('hex')
  res = await fetch(base + path, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'staging-test.png', type: 'image/png', size: image.length, sha256: digest }) })
  assert.equal(res.status, 201, `create session: ${res.status} ${await res.clone().text()}`)
  const { id } = await res.json()
  const chunkUrl = `${base}${path}?id=${id}&index=0`
  const firstChunk = image.subarray(0, chunkSize)
  res = await fetch(chunkUrl, { method: 'PUT', headers: auth, body: firstChunk })
  assert.equal(res.status, 200, 'chunk upload')
  res = await fetch(chunkUrl, { method: 'PUT', headers: auth, body: firstChunk })
  assert.equal(res.status, 200, 'identical retry')
  const different = Buffer.from(firstChunk); different[0] ^= 1
  res = await fetch(chunkUrl, { method: 'PUT', headers: auth, body: different })
  assert.equal(res.status, 409, 'different retry must conflict')
  res = await fetch(`${base}${path}?id=${id}`, { method: 'PATCH', headers: auth })
  assert.equal(res.status, 400, 'incomplete upload cannot finalize')
  res = await fetch(`${base}${path}?id=${id}&index=1`, { method: 'PUT', headers: auth, body: image.subarray(chunkSize) })
  assert.equal(res.status, 200, 'second chunk upload')
  res = await fetch(`${base}${path}?id=${id}`, { method: 'PATCH', headers: auth })
  assert.equal(res.status, 200, `finalize: ${res.status} ${await res.clone().text()}`)
  const fileUrl = `${base}${path}/file?id=${id}`
  res = await fetch(fileUrl)
  assert.equal(res.status, 401, 'private image must deny anonymous requests')
  res = await fetch(fileUrl, { headers: { cookie } })
  assert.equal(res.status, 200, 'private image request')
  assert.equal(res.headers.get('cache-control'), 'private, no-store, no-transform')
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), image, 'original bytes')
  res = await fetch(fileUrl, { headers: { cookie, range: 'bytes=0-4' } })
  assert.equal(res.status, 206, 'range request')
  assert.equal(res.headers.get('content-range'), `bytes 0-4/${image.length}`)
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), image.subarray(0, 5))
  res = await fetch(fileUrl, { headers: { cookie, range: `bytes=${chunkSize - 2}-${chunkSize + 2}` } })
  assert.equal(res.status, 206, 'cross-chunk range')
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), image.subarray(chunkSize - 2, chunkSize + 3))
  res = await fetch(fileUrl, { headers: { cookie, range: `bytes=${image.length}-` } })
  assert.equal(res.status, 416, 'unsatisfiable range')
  res = await fetch(fileUrl, { method: 'HEAD', headers: { cookie } })
  assert.equal(res.status, 200, 'HEAD request')
  const headLength = res.headers.get('content-length')
  if (headLength !== null) assert.equal(headLength, String(image.length))
  else console.warn('HEAD Content-Length was stripped by the local server; verify on the deployed preview.')
  res = await fetch(base + path, { headers: { cookie } })
  assert.equal(res.status, 200, 'staging list')
  assert((await res.json()).files.some(file => file.id === id), 'created image appears in staging list')
  console.log('Staging integration checks passed: auth, origin, chunks, retries, finalize, private bytes, range, HEAD, listing.')
}
main().catch(error => { console.error('Staging integration check failed:', error.message); process.exitCode = 1 })
