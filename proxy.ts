import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from "@/lib/admin-auth"

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const firstSegment = pathname.split("/")[1]
  const isPrivateLocaleRoute = pathname.startsWith("/admin") || pathname.startsWith("/affiliate") || pathname === "/booking/manage" || pathname.startsWith("/booking-review/")
  const routeLocale = firstSegment === "vi" || firstSegment === "ko" ? firstSegment : isPrivateLocaleRoute ? "session" : "en"
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-lotus-locale", routeLocale)

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (pathname === "/admin") return NextResponse.next({ request: { headers: requestHeaders } })
    if (!(await verifyAdminSessionToken(request.cookies.get(ADMIN_SESSION_COOKIE)?.value))) {
      return NextResponse.redirect(new URL("/admin", request.url))
    }
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  const referralCode = request.nextUrl.searchParams.get("ref")
  if (!referralCode || pathname === "/affiliate/track" || pathname.startsWith("/affiliate/")) {
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  const cleanDestination = request.nextUrl.clone()
  cleanDestination.searchParams.delete("ref")
  cleanDestination.searchParams.delete("campaign")

  const trackingUrl = new URL("/affiliate/track", request.url)
  trackingUrl.searchParams.set("ref", referralCode.slice(0, 32))
  const campaign = request.nextUrl.searchParams.get("campaign")
  if (campaign) trackingUrl.searchParams.set("campaign", campaign.slice(0, 64))
  trackingUrl.searchParams.set("returnTo", `${cleanDestination.pathname}${cleanDestination.search}`)
  return NextResponse.rewrite(trackingUrl, { request: { headers: requestHeaders } })
}

export const config = {
  matcher: ["/admin/:path*", "/((?!api|_next/static|_next/image|favicon.ico|.*\\.).*)"],
}
