const isDevelopment = process.env.NODE_ENV !== "production"
const scriptSources = ["'self'", "'unsafe-inline'", "https://www.googletagmanager.com", ...(isDevelopment ? ["'unsafe-eval'"] : [])]

const contentSecurityPolicy = [
  "default-src 'self'",
  "img-src 'self' data: https:",
  "style-src 'self' 'unsafe-inline'",
  `script-src ${scriptSources.join(" ")}`,
  "connect-src 'self' https://vitals.vercel-insights.com https://vercel.com https://*.blob.vercel-storage.com https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com",
  "font-src 'self' data:",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
].join("; ")

/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["mediainfo.js"],
  outputFileTracingIncludes: { "/api/admin/media/upload": ["./node_modules/mediainfo.js/dist/MediaInfoModule.wasm"] },
  images: {
    unoptimized: true,
    localPatterns: [{ pathname: "/images/**", search: "" }, { pathname: "/api/media" }, { pathname: "/api/image" }],
    remotePatterns: [{ protocol: "https", hostname: "hebbkx1anhila5yf.public.blob.vercel-storage.com" }],
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Report-only until the policy has been observed in production without violations.
          { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
          ...(process.env.VERCEL_ENV === "preview" ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
        ],
      },
    ]
  },
}

export default nextConfig
