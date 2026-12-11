import { type NextRequest, NextResponse } from "next/server"
import { isAdminAuthenticated } from "@/lib/admin-auth"
import { listWebsiteImages } from "@/lib/db/website-media"

export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const files = await listWebsiteImages(request.nextUrl.searchParams.get("search") ?? "")
    return NextResponse.json({ files }, { headers: { "Cache-Control": "private, no-store" } })
  } catch {
    return NextResponse.json({ error: "Image library unavailable" }, { status: 503 })
  }
}
