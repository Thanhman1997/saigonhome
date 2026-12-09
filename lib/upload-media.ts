import { upload } from "@vercel/blob/client"

const CHUNK_SIZE = 1024 * 1024
const IMAGE_LIMIT = 8 * CHUNK_SIZE
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"])
const ENDPOINT = "/api/admin/media/upload"

async function send(url: string, init: RequestInit) {
  const response = await fetch(url, init)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error ?? "Upload failed")
  return data
}

export async function uploadMedia(file: File): Promise<string> {
  if (file.type === "video/mp4" || file.type === "video/webm") {
    const safeName = file.name.replace(/[^\w.\-]+/g, "-")
    const blob = await upload(`lotus-wellness/${Date.now()}-${safeName}`, file, { access: "private", handleUploadUrl: "/api/admin/upload/client", contentType: file.type, multipart: file.size > 20 * 1024 * 1024 })
    return `/api/media?pathname=${encodeURIComponent(blob.pathname)}`
  }
  if (!IMAGE_TYPES.has(file.type) || !file.size || file.size > IMAGE_LIMIT) throw new Error("Choose a JPEG, PNG, WebP or still GIF up to 8 MB")
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
  const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  let id: string | null = null
  try {
    const session = await send(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size, type: file.type, sha256 }) })
    id = session.id
    for (let index = 0; index < Math.ceil(file.size / CHUNK_SIZE); index++) {
      await send(`${ENDPOINT}?id=${encodeURIComponent(session.id)}&index=${index}`, { method: "PUT", body: file.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE) })
    }
    const result = await send(`${ENDPOINT}?id=${encodeURIComponent(session.id)}`, { method: "PATCH" })
    id = null
    return result.url as string
  } catch (error) {
    if (id) {
      try { await send(`${ENDPOINT}?id=${encodeURIComponent(id)}`, { method: "DELETE" }) } catch { /* A finalized image is never deleted by cancellation. */ }
    }
    throw error
  }
}
