import type { Metadata } from "next";
import Link from "next/link";
import { LocaleToggle } from "@/components/locale-toggle";
import { Logo } from "@/components/logo";
import { ParticleMark } from "@/components/particle-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.app.login.meta.title };
}

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8" />
    </svg>
  );
}

export default async function LoginPage() {
  await setLocale();

  return (
    <main className="flex min-h-full flex-1 flex-col overflow-x-clip">
      <header className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between px-5">
        <Logo animate={false} className="[--h:1.5rem]" />
        <div className="flex items-center gap-1">
          <LocaleToggle
            locale={await setLocale()}
            labels={t.components.language}
          />
          <ThemeToggle labels={t.components.theme} />
        </div>
      </header>

      {/* /brand2's first viewport: the claim left, the particle mark right */}
      <div className="mx-auto grid w-full max-w-[1240px] flex-1 items-center gap-2 px-5 pt-10 pb-6 lg:min-h-[min(calc(100dvh-4rem),820px)] lg:grid-cols-2 lg:gap-8 lg:py-6">
        <section className="grid justify-items-start gap-7">
          <h1 className="display text-[clamp(3rem,7vw,5.75rem)]">
            {t.app.login.title}
            <br />
            <span className="text-muted-foreground">
              {t.app.login.titleRest}
            </span>
          </h1>
          <Link href="/oss-house/oss" className="btn btn-primary" data-press>
            <GithubMark />
            {t.app.login.github}
          </Link>
          <p className="text-muted-foreground max-w-[46ch] text-[1.0625rem] leading-relaxed">
            {t.app.login.lead}
          </p>
          <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem]">
            <span className="tag text-foreground rounded-full px-2 shadow-[inset_0_0_0_1px_var(--border)] dark:text-[var(--brand)]">
              {t.app.login.sample}
            </span>
            {t.app.login.demo}
          </p>
        </section>

        <div className="relative h-[clamp(260px,50vw,420px)] lg:h-[min(560px,70dvh)]">
          <ParticleMark fill={0.6} />
        </div>
      </div>
    </main>
  );
}
