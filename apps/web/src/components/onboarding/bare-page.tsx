import Link from "next/link";
import type { ReactNode } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { setLocale, t } from "@/i18n/generated";

/**
 * The frame for pages outside a workspace (/start, /new, /invite): the login
 * page's header over one centred column, since there is no sidebar to show yet.
 */
export async function BarePage({
  children,
  wide = false,
}: {
  children: ReactNode;
  /** room for a form and its preview side by side */
  wide?: boolean;
}) {
  const locale = await setLocale();
  return (
    <main className="flex min-h-full flex-1 flex-col">
      <header className="hero-gutter mx-auto flex h-16 w-full max-w-[calc(1240px+2*var(--hero-g))] items-center justify-between">
        <Link href="/login" aria-label="OSS">
          <Logo animate={false} className="[--h:1.5rem]" />
        </Link>
        <div className="flex items-center gap-1">
          <LocaleToggle locale={locale} labels={t.components.language} />
          <ThemeToggle labels={t.components.theme} />
        </div>
      </header>
      <div className="grid flex-1 place-items-center px-4 py-12">
        <div className={wide ? "w-full max-w-5xl" : "w-full max-w-md"}>
          {children}
        </div>
      </div>
    </main>
  );
}

/** Title and lead of a bare page, in the settings pages' type. */
export function BareHeading({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="mb-8">
      <h1 className="display text-4xl">{title}</h1>
      <p className="text-muted-foreground mt-2">{lead}</p>
    </div>
  );
}
