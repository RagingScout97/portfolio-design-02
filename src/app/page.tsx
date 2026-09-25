import Link from "next/link";

import { siteContent } from "@/data/site";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-start justify-center gap-4 px-8 py-16 font-sans">
      <h1 className="text-2xl font-medium tracking-tight">{siteContent.name}</h1>
      <p className="text-sm text-foreground/70">{siteContent.tagline}</p>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {siteContent.links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="underline underline-offset-4 hover:text-white"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
