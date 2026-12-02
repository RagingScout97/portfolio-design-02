import type { Metadata } from "next";
import { IBM_Plex_Mono, Syne } from "next/font/google";

import "./admin.css";

const syne = Syne({ variable: "--font-display", subsets: ["latin"], weight: ["600", "700"], display: "swap" });
const plex = IBM_Plex_Mono({ variable: "--font-system", subsets: ["latin"], weight: ["400", "500"], display: "swap" });

export const metadata: Metadata = {
  title: "R97 // Control",
  description: "Content admin for ragingscout97.in",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="en" className={`${syne.variable} ${plex.variable}`}>
      <body className="adm-body">{children}</body>
    </html>
  );
}
