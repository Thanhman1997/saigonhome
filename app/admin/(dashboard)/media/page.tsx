import { list } from "@vercel/blob"
import { MediaGallery } from "@/components/admin/media-gallery"
import { assertAdmin } from "@/lib/admin-auth"
import { listWebsiteMedia } from "@/lib/db/website-media"

export const metadata = { title: "Media Library" }

export default async function AdminMediaPage() {
  await assertAdmin()
  let files: Awaited<ReturnType<typeof listWebsiteMedia>> = []
  let storageError = false
  try { files = await listWebsiteMedia() } catch { storageError = true }
  let videoStorageError = false
  try {
    const { blobs } = await list({ prefix: "lotus-wellness/" })
    files = [...files, ...blobs.filter((blob) => /\.(mp4|webm)$/i.test(blob.pathname)).map((blob) => ({
      url: `/api/media?pathname=${encodeURIComponent(blob.pathname)}`,
      pathname: blob.pathname,
      size: blob.size,
      uploadedAt: blob.uploadedAt.toISOString(),
      contentType: /\.webm$/i.test(blob.pathname) ? "video/webm" : "video/mp4",
    }))]
  } catch { videoStorageError = true }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Media Library</h1>
        <p className="text-sm text-muted-foreground">New images and homepage videos are stored in the project database. Existing Blob-backed media remains available and is not moved or deleted.</p>
      </div>
      {storageError && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">The image library is unavailable. Please try again later.</p>}
      {videoStorageError && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">Existing videos could not be loaded from Blob storage. Database images are unaffected.</p>}
      <MediaGallery files={files} />
    </div>
  )
}
