import { notFound } from "next/navigation"
import { stagingMediaEnabled } from "@/lib/db/staging-media"
import { StagingMediaPanel } from "@/components/admin/staging-media-panel"

export const metadata = { title: "Staging Media Lab" }

export default function StagingMediaPage() {
  if (!stagingMediaEnabled()) notFound()
  return <StagingMediaPanel />
}
