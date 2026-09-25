import { navigation } from "@/data/navigation";
import { profile } from "@/data/profile";

/**
 * Phase A placeholder — continuous page shell only.
 * Visual design begins in Phase B / hero in Phase C.
 */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col gap-8 px-6 py-12 font-sans md:px-10">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs tracking-[0.2em] text-foreground/50">
          SYSTEM // PHASE A
        </p>
        <h1 className="text-2xl font-medium tracking-tight">{profile.handle}</h1>
        <p className="text-sm text-foreground/70">{profile.roles.join(" / ")}</p>
      </header>

      <nav aria-label="System coordinates">
        <ul className="flex flex-col gap-1 font-mono text-sm text-foreground/60">
          {navigation.map((item) => (
            <li key={item.id}>
              <a
                href={item.href}
                className="hover:text-foreground underline-offset-4 hover:underline"
              >
                {item.code} / {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <p className="max-w-md font-mono text-xs text-foreground/40">
        Architecture reset complete. Awaiting Phase B visual system.
      </p>
    </main>
  );
}
