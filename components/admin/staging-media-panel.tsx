"use client"

import { useRef, useState } from "react"
import useSWR from "swr"
import Link from "next/link"
import Image from "next/image"
import { Loader2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"

const ENDPOINT = "/api/admin/staging-media"
const CHUNK_SIZE = 1024 * 1024
const LIMIT = 8 * CHUNK_SIZE

type FileEntry = { id: string; name: string; size: number; type: string; createdAt: string }
async function fetcher(url: string): Promise<{ files: FileEntry[] }> {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Cannot load staging images")
  return response.json()
}
async function send(url: string, init: RequestInit) {
  const response = await fetch(url, init)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || "Upload failed")
  return result
}

export function StagingMediaPanel() {
  const { data, error, mutate } = useSWR(ENDPOINT, fetcher)
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [deleting, setDeleting] = useState<string | null>(null)
  const files = data?.files.filter((file) => file.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))

  async function remove(file: FileEntry) {
    if (!window.confirm(`Delete ${file.name} from staging? This cannot be undone.`)) return
    setDeleting(file.id)
    setMessage(null)
    try {
      await send(`${ENDPOINT}/asset?id=${encodeURIComponent(file.id)}`, { method: "DELETE" })
      await mutate()
      setMessage("Image deleted from staging. The live site was not changed.")
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not delete image")
    } finally {
      setDeleting(null)
    }
  }

  async function uploadFiles(selected: File[]) {
    if (!selected.length || progress) return
    setMessage(null)
    setProgress("Preparing images…")
    const failures: string[] = []
    let completed = 0
    for (const [fileIndex, file] of selected.entries()) {
      if (!file.size || file.size > LIMIT || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
        failures.push(`${file.name}: choose a JPEG, PNG, WebP or non-animated GIF up to 8 MB`)
        continue
      }
      let sessionId: string | null = null
      try {
        setProgress(`Checking image ${fileIndex + 1} of ${selected.length}…`)
        const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
        const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
        const session = await send(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size, type: file.type, sha256 }) })
        sessionId = session.id
        const total = Math.ceil(file.size / CHUNK_SIZE)
        for (let index = 0; index < total; index++) {
          setProgress(`Image ${fileIndex + 1} of ${selected.length}: uploading ${index + 1} of ${total}…`)
          await send(`${ENDPOINT}?id=${encodeURIComponent(session.id)}&index=${index}`, { method: "PUT", body: file.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE) })
        }
        setProgress(`Validating image ${fileIndex + 1} of ${selected.length}…`)
        await send(`${ENDPOINT}?id=${encodeURIComponent(session.id)}`, { method: "PATCH" })
        sessionId = null
        completed++
      } catch (cause) {
        let reason = cause instanceof Error ? cause.message : "Upload failed"
        if (sessionId) {
          try {
            await send(`${ENDPOINT}?id=${encodeURIComponent(sessionId)}`, { method: "DELETE" })
          } catch {
            reason += "; the incomplete upload could not be cancelled, so refresh to check its status"
          }
        }
        failures.push(`${file.name}: ${reason}`)
      }
    }
    try {
      await mutate()
    } catch {
      failures.push("Could not refresh the image list; refresh the page to check the results")
    }
    setMessage(`${completed} of ${selected.length} images saved to private staging. ${failures.join(". ")}`)
    setProgress(null)
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href="/admin/media" className="text-sm text-muted-foreground underline">Back to media library</Link>
        <h1 className="text-2xl font-semibold text-foreground">Staging media lab</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">Private test images are stored in the isolated Neon staging branch. Existing media and the live website are unchanged. Video uploads are disabled until performance testing is complete.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={input} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple disabled={Boolean(progress)} aria-label="Choose staging images" onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ""; void uploadFiles(files) }} />
        <Button type="button" disabled={Boolean(progress)} onClick={() => input.current?.click()}>{progress ? <Loader2 className="animate-spin" /> : <Upload />} {progress ?? "Upload test images"}</Button>
        <span className="text-sm text-muted-foreground">JPEG, PNG, WebP or still GIF · max 8 MB</span>
      </div>
      {message && <p role="status" className="text-sm text-foreground">{message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">Could not load staging images. No live data was changed.</p>}
      {!data && !error && <p className="text-sm text-muted-foreground">Loading staging images…</p>}
      {data && data.files.length > 0 && <div className="flex flex-col gap-2"><label htmlFor="staging-media-search" className="text-sm font-medium text-foreground">Search test images</label><input id="staging-media-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} className="w-full max-w-sm rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground" placeholder="Search by file name" /></div>}
      {data?.files.length === 0 && <p className="rounded-lg border border-border p-6 text-sm text-muted-foreground">No test images yet.</p>}
      {files?.length === 0 && data && data.files.length > 0 && <p className="text-sm text-muted-foreground">No matching images among the most recent 100 test images.</p>}
      {files && files.length > 0 && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{files.map((file) => <div key={file.id} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2"><Image src={`${ENDPOINT}/file?id=${encodeURIComponent(file.id)}`} alt={file.name} width={400} height={400} unoptimized className="aspect-square w-full rounded-md object-cover" /><p className="truncate text-sm text-foreground" title={file.name}>{file.name}</p><p className="text-sm text-muted-foreground">{file.type} · {(file.size / 1024).toFixed(1)} KB</p><p className="text-sm text-muted-foreground">Uploaded {new Date(file.createdAt).toLocaleDateString("en-GB", { timeZone: "UTC" })} · Private</p><Button type="button" variant="outline" size="sm" disabled={Boolean(deleting)} onClick={() => void remove(file)} aria-label={`Delete ${file.name} from staging`}>{deleting === file.id ? "Deleting…" : "Delete"}</Button></div>)}</div>}
    </section>
  )
}
