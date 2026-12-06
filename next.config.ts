import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const ADMIN_HOST = "admin.ragingscout97.in";
// The admin UI (browser) talks to the content API; the public site only fetches it server-side.
const apiOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_CONTENT_API_URL || "https://portfolio-api.ragingscout97.in").origin;
  } catch {
    return "";
  }
})();

// The site is statically rendered, so a nonce-less CSP (per the Next.js CSP guide).
// React needs 'unsafe-eval' only in development for error overlays.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  // api.github.com + raw.githubusercontent.com: the admin's "Import from GitHub" (repo list + portfolio.json, read-only).
  `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ""} https://api.github.com https://raw.githubusercontent.com`,
  // 03 / PLAY embeds the owner's live games (src/features/games/registry.tsx) after "Play here".
  "frame-src https://spikeline.ragingscout97.in https://bitesurvive.ragingscout97.in",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Hide the dev-only route indicator ("N" badge). Errors still surface in dev.
  devIndicators: false,
  // Don't advertise the framework in responses.
  poweredByHeader: false,
  experimental: {
    // Two root layouts — (site) and (admin) — so the 404 page is global.
    globalNotFound: true,
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      { source: "/admin", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  async rewrites() {
    return {
      // admin.ragingscout97.in/ serves the admin app.
      beforeFiles: [{ source: "/", has: [{ type: "host", value: ADMIN_HOST }], destination: "/admin" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
