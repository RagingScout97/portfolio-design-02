import type { Metadata } from "next";
import Link from "next/link";

import "./globals.css";

export const metadata: Metadata = {
  title: "404 // Signal lost",
  description: "This route does not exist.",
};

/** Required because the app has two root layouts: (site) and (admin). */
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body className="page-shell">
        <main style={{ minHeight: "100vh", display: "grid", placeContent: "center", gap: "1rem", padding: "1rem" }}>
          <p style={{ fontFamily: "monospace", letterSpacing: "0.2em", color: "var(--foreground-muted)" }}>
            404 // SIGNAL LOST
          </p>
          <Link href="/" style={{ color: "var(--signal)" }}>
            Return to root
          </Link>
        </main>
      </body>
    </html>
  );
}
