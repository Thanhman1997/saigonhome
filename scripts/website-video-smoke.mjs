import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { Pool } from 'pg'

async function main() {
  const url = new URL(process.env.DATABASE_URL || '')
  assert.equal(url.hostname, 'ep-sparkling-fire-aw5mqsjz.c-12.us-east-1.aws.neon.tech')
  assert.notEqual(process.env.VERCEL_ENV, 'production')
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const client = await pool.connect()
  let id
  try {
    const result = await client.query("SELECT current_setting('neon.branch_id', true) AS branch")
    assert.equal(result.rows[0].branch, 'br-little-night-aw1bvci4')
    const base = `http://localhost:${process.env.DEV_PORT || 3000}`
    const endpoint = `${base}/api/admin/media/upload`
    const payload = `${Date.now()}.${randomBytes(16).toString('hex')}`
    const key = `lotus-wellness-admin-session:${process.env.ADMIN_SECRET}:${process.env.ADMIN_EMAIL.trim().toLowerCase()}`
    const cookie = `lw_admin_session=${payload}.${createHmac('sha256', key).update(payload).digest('hex')}`
    const auth = { cookie, origin: base }
    assert.equal((await fetch(endpoint, { method: 'POST', headers: { origin: base }, body: '{}' })).status, 401)
    assert.equal((await fetch(endpoint, { method: 'POST', headers: { cookie, origin: 'https://untrusted.example' }, body: '{}' })).status, 403)
    const bytes = readFileSync('lib/staging-video-test.mp4')
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    let response = await fetch(endpoint, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'video-smoke-test.mp4', type: 'video/mp4', size: bytes.length, sha256 }) })
    assert.equal(response.status, 201, await response.clone().text())
    id = (await response.json()).id
    assert.equal((await fetch(`${base}/api/video?id=${id}`)).status, 404)
    const chunkSize = 1024 * 1024
    for (let index = 0; index < Math.ceil(bytes.length / chunkSize); index++) {
      response = await fetch(`${endpoint}?id=${id}&index=${index}`, { method: 'PUT', headers: auth, body: bytes.subarray(index * chunkSize, (index + 1) * chunkSize) })
      assert.equal(response.status, 200, await response.clone().text())
    }
    response = await fetch(`${endpoint}?id=${id}`, { method: 'PATCH', headers: auth })
    assert.equal(response.status, 200, await response.clone().text())
    assert.equal((await response.json()).url, `/api/video?id=${id}`)
    response = await fetch(`${base}/api/video?id=${id}`, { headers: { range: 'bytes=100-199' } })
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('content-type'), 'video/mp4')
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes.subarray(100, 200))
    response = await fetch(`${base}/api/video?id=${id}`)
    assert.equal(response.status, 200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes)
    assert.equal((await fetch(`${base}/api/video?id=${id}`, { headers: { range: `bytes=${bytes.length}-` } })).status, 416)
    assert.equal((await fetch(`${endpoint}?id=${id}`, { method: 'DELETE', headers: auth })).status, 409)
    console.log('Passed: admin and origin, private draft, upload, finalize, streaming, range and cancellation protection.')
  } finally {
    if (id) {
      await client.query('BEGIN')
      try {
        const found = await client.query('SELECT asset_id FROM media_versions WHERE id=$1 AND asset_id IN (SELECT id FROM media_assets WHERE name=$2)', [id, 'video-smoke-test.mp4'])
        if (found.rows.length === 1) {
          await client.query('DELETE FROM website_media_uploads WHERE version_id=$1', [id])
          await client.query('DELETE FROM media_chunks WHERE version_id=$1', [id])
          await client.query('UPDATE media_assets SET current_version_id=NULL WHERE id=$1 AND current_version_id=$2', [found.rows[0].asset_id, id])
          await client.query('DELETE FROM media_versions WHERE id=$1', [id])
          await client.query('DELETE FROM media_assets WHERE id=$1', [found.rows[0].asset_id])
        }
        await client.query('COMMIT')
      } catch (error) { await client.query('ROLLBACK'); throw error }
    }
    client.release()
    await pool.end()
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1 })
