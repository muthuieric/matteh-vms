import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The browser talks to this site and to its own Supabase project, nothing else.
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const supabaseSocket = supabaseUrl.replace(/^http/, "ws");
const LEGACY_LOGO_BUCKET = "pub-cdeae69d6505439abecf6e0edbd7cf72.r2.dev";

// Cloudflare Turnstile on the sign-in pages, only when it is configured.
const captchaSource = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  ? " https://challenges.cloudflare.com"
  : "";

const cspDirectives = [
  "default-src 'self'",
  // 'unsafe-inline' stays: Next.js puts inline bootstrap scripts in statically
  // rendered pages, and a nonce would force every page to render per request.
  // 'unsafe-eval' is only needed by the development server.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${captchaSource}`,
  `frame-src 'self'${captchaSource}`,
  // React style attributes and the phone input need inline styles.
  "style-src 'self' 'unsafe-inline'",
  // Visitor photos are opened with short-lived links to the private bucket.
  `img-src 'self' data: blob: https://*.r2.cloudflarestorage.com https://${LEGACY_LOGO_BUCKET}`,
  "font-src 'self'",
  `connect-src 'self' ${supabaseUrl} ${supabaseSocket}`.trim(),
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: cspDirectives.join("; "),
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains; preload",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(self)",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Development only: lets a phone on the same Wi-Fi open the dev server by its address.
  // Without it the page never becomes usable there and keeps reloading.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: LEGACY_LOGO_BUCKET },
    ],
  },
  async redirects() {
    const removed = [
      "/pricing",
      "/features",
      "/digital-visitor-logbook-kenya",
      "/qr-code-visitor-management-system",
      "/visitor-management-for-office-buildings",
      "/visitor-management-system-kenya",
      "/visitor-management-system-nairobi",
    ];
    return removed.map((source) => ({ source, destination: "/", permanent: false }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
