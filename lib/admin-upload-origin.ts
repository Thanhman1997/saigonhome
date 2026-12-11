export function isTrustedAdminUploadOrigin(request: Request): boolean {
  const origin = request.headers.get("origin")
  if (!origin) return false

  try {
    if (new URL(origin).origin !== origin) return false

    const configured = [
      process.env.NEXT_PUBLIC_SITE_URL,
      process.env.VERCEL_URL,
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
    ]
    if (process.env.VERCEL_ENV !== "production") {
      configured.push(process.env.PREVIEW_SITE_URL, process.env.VERCEL_BRANCH_URL, process.env.V0_RUNTIME_URL, process.env.V0_DEV_APP_URL, process.env.V0_BUILD_URL, process.env.V0_SANDBOX_URL)
    }
    const trusted = configured.flatMap((value) => {
      if (!value) return []
      try {
        const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
        return url.protocol === "https:" || url.protocol === "http:" ? [url.origin] : []
      } catch {
        return []
      }
    })
    const requestUrl = new URL(request.url)
    const local = process.env.NODE_ENV !== "production" && requestUrl.hostname === "localhost" && requestUrl.origin === origin
    return trusted.includes(origin) || local
  } catch {
    return false
  }
}
