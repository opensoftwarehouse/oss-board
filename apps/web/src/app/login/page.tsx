import type { Metadata } from "next";
import Link from "next/link";
import { LocaleToggle } from "@/components/locale-toggle";
import { Logo } from "@/components/logo";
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
    <main className="flex min-h-full flex-1 flex-col">
      <header className="flex h-16 items-center justify-between border-b px-4 sm:px-8">
        <Logo animate={false} className="[--h:1.75rem]" />
        <div className="flex items-center gap-1">
          <LocaleToggle
            locale={await setLocale()}
            labels={t.components.language}
          />
          <ThemeToggle labels={t.components.theme} />
        </div>
      </header>

      <div className="bg-border grid flex-1 grid-cols-1 gap-px lg:grid-cols-[1fr_28rem]">
        <section className="bg-background flex min-h-[40vh] flex-col justify-between p-6 sm:p-10">
          <p className="label text-muted-foreground">{t.app.login.sample}</p>
          <div>
            <h1 className="display max-w-[14ch] text-5xl sm:text-7xl">
              {t.app.login.title}
            </h1>
            <p className="text-muted-foreground mt-6 max-w-[46ch]">
              {t.app.login.lead}
            </p>
          </div>
        </section>

        <section className="bg-background flex flex-col justify-end gap-4 p-6 sm:p-10">
          <Link
            href="/oss-house/oss"
            className="btn btn-brand w-full"
            data-press
          >
            <GithubMark />
            {t.app.login.github}
          </Link>
          <p className="text-muted-foreground text-[0.8125rem]">
            {t.app.login.demo}
          </p>
        </section>
      </div>
    </main>
  );
}
