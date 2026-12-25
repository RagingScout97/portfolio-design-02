import type { Metadata } from "next";
import { IBM_Plex_Mono, Syne } from "next/font/google";

import { SystemChrome } from "@/components/system/SystemChrome";
import { AssembleLayer } from "@/features/assemble/AssembleLayer";
import { GlitchHover } from "@/features/glitch/GlitchHover";
import { SectionProvider } from "@/features/system/SectionProvider";
import { getContent } from "@/lib/content";

import "../globals.css";

const syne = Syne({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-system",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

const title = "RAGINGSCOUT97 // System Interface";
const description =
  "Software Engineer / AI Platform Engineer — experimental system interface portfolio.";

// Share image: opengraph-image.png next to this file.
export const metadata: Metadata = {
  metadataBase: new URL("https://www.ragingscout97.in"),
  title,
  description,
  openGraph: { title, description, url: "/", siteName: "RAGINGSCOUT97", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { navigation } = await getContent();

  return (
    <html
      lang="en"
      className={`${syne.variable} ${ibmPlexMono.variable} h-full antialiased`}
    >
      <body className="page-shell">
        <SectionProvider navigation={navigation}>
          <div className="page-guides" aria-hidden />
          <AssembleLayer />
          <GlitchHover />
          <SystemChrome />
          {children}
        </SectionProvider>
      </body>
    </html>
  );
}
