import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { TaskChip } from "@/app/login/task-chip";
import { LabelTag } from "@/components/board/label-tag";
import { LocaleToggle } from "@/components/locale-toggle";
import { DitherScene } from "@/components/scene/dither-scene";
import { ThemeToggle } from "@/components/theme-toggle";
import { setLocale, t } from "@/i18n/generated";
import { DATA_SOURCE } from "@/lib/data-source";
import { AgentFeed } from "./agent-feed";
import { EnterToContinue } from "./enter-to-continue";
import { Finale } from "./finale";
import { HeroStage } from "./hero-stage";
import { KeyboardFigure } from "./keyboard";
import { Manifesto } from "./manifesto";
import { NavLogo } from "./nav-logo";
import { Shot } from "./shot";
import agentsDark from "./shots/agents-dark.png";
import agentsLight from "./shots/agents-light.png";
import { Twins } from "./twins";
import "./landing.css";

// the real backend has no sample board: its calls to action sign in
const DEMO = DATA_SOURCE === "demo" ? "/oss-house/oss" : "/login";
const REPO = "https://github.com/opensoftwarehouse/oss-board";

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8" />
    </svg>
  );
}

/** the page's column: the app's 1240px container with the hero's gutters */
function Wrap({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`hero-gutter mx-auto w-full max-w-[calc(1240px+2*var(--hero-g))] ${className}`}
    >
      {children}
    </div>
  );
}

/** a section head split in two (Linear): the title left, the lead right */
function SplitHead({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-6 md:grid-cols-12 md:items-end">
      <h2 className="display text-[clamp(2rem,4vw,3.25rem)] md:col-span-6">
        {title}
      </h2>
      <div className="md:col-span-5 md:col-start-8">{children}</div>
    </div>
  );
}

/** The landing at `/`: server-rendered copy around the real board. */
export async function Landing() {
  const locale = await setLocale();
  const L = t.components.landing;
  const K = L.keyboard.k;

  return (
    <main className="landing flex min-h-full flex-1 flex-col overflow-x-clip">
      {/* Floating bar (Linear) */}
      <header className="landing-nav">
        <Wrap>
          <div className="landing-nav__bar">
            <Link href="/landing" aria-label="OSS">
              <NavLogo />
            </Link>
            <nav className="text-muted-foreground hidden items-center gap-7 text-sm md:flex">
              <a href="#keyboard">{L.nav.keyboard}</a>
              <a href="#realtime">{L.nav.realtime}</a>
              <a href="#agents">{L.nav.agents}</a>
              <a href={REPO}>{L.nav.github}</a>
            </nav>
            <div className="flex items-center gap-1">
              <LocaleToggle locale={locale} labels={t.components.language} />
              <ThemeToggle labels={t.components.theme} />
              <Link
                href={DEMO}
                className="btn btn-primary ml-2 hidden h-9 px-3.5 text-sm sm:inline-flex"
              >
                {L.nav.demo}
              </Link>
            </div>
          </div>
        </Wrap>
      </header>

      {/* Hero (Linear): the claim top-left, the real board laid back in
          perspective and running off the page. It is live: one click
          swings it flat. */}
      <section className="landing-hero">
        <Wrap>
          <div className="hero-copy relative z-10">
            <h1 className="display text-[clamp(2.75rem,6.4vw,5.5rem)]">
              <span className="hero-line" style={{ "--i": 0 } as CSSProperties}>
                <span>
                  {L.hero.title} <TaskChip />
                </span>
              </span>
              <span
                className="hero-line text-muted-foreground"
                style={{ "--i": 1 } as CSSProperties}
              >
                <span>{L.hero.titleRest}</span>
              </span>
            </h1>
            <p className="hero-lead">{L.hero.lead}</p>
            <div className="hero-cta flex flex-wrap gap-3">
              <Link href={DEMO} className="btn btn-primary">
                {L.hero.cta}
                <kbd aria-hidden>↵</kbd>
              </Link>
              <a href={REPO} className="btn btn-line">
                <GithubMark />
                {L.hero.github}
              </a>
            </div>
            <p className="hero-note">
              <span className="hero-note__live">
                <i aria-hidden />
                {L.hero.live}
              </span>
              <span className="hero-note__text">{L.hero.note}</span>
            </p>
          </div>
        </Wrap>
        <HeroStage title={L.hero.board} tryLabel={L.hero.try} />
      </section>

      {/* Manifesto (Air): one paragraph that reads itself as you scroll */}
      <section className="landing-section">
        <Wrap>
          <Manifesto text={L.manifesto} />
        </Wrap>
      </section>

      {/* Keyboard (Linear "Unlike any tool"): a live keyboard card and a
          narrow one */}
      <section id="keyboard" className="landing-section">
        <Wrap>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="display text-[clamp(2rem,4vw,3.25rem)]">
              {L.keyboard.title}
            </h2>
            <p className="landing-lead mx-auto mt-4">{L.keyboard.lead}</p>
          </div>
          <div className="mt-12 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <article className="landing-card">
              <div className="landing-card__figure grid place-items-center px-6 pt-12 sm:px-10">
                <KeyboardFigure
                  shortcuts={[
                    { key: "C", name: K.create },
                    { key: "⌘K", name: K.palette },
                    { key: "J", name: K.next },
                    { key: "K", name: K.prev },
                    { key: "?", name: K.help },
                  ]}
                />
              </div>
              <div className="landing-card__text text-center">
                <h3>{L.keyboard.keysTitle}</h3>
                <p className="mx-auto max-w-md">{L.keyboard.keysBody}</p>
              </div>
            </article>
            <article className="landing-card">
              <div className="landing-card__figure relative min-h-72">
                <DitherScene
                  className="absolute inset-0"
                  scenes={["signal", "mesh"]}
                />
              </div>
              <div className="landing-card__text text-center">
                <h3>{L.keyboard.fastTitle}</h3>
                <p className="mx-auto max-w-sm">{L.keyboard.fastBody}</p>
              </div>
            </article>
          </div>
        </Wrap>
      </section>

      {/* Realtime: the real app open twice, you and a teammate, with the
          sync between them named as it happens */}
      <section id="realtime" className="landing-section">
        <Wrap>
          <SplitHead title={L.twins.title}>
            <p className="landing-lead">{L.twins.lead}</p>
          </SplitHead>
          <div className="mt-12">
            <Twins
              you={L.twins.you}
              mate={L.twins.mate}
              hint={L.twins.hint}
              waiting={L.twins.waiting}
              synced={L.twins.synced}
              title={L.hero.board}
            />
          </div>
        </Wrap>
      </section>

      {/* Agents (Linear "self-driving"): split head with a link, then the
          board with agent cursors, laid back, its activity list over a corner */}
      <section id="agents" className="landing-section">
        <Wrap>
          <SplitHead title={L.agents.title}>
            <p className="landing-lead">{L.agents.lead}</p>
            <Link href={DEMO} className="landing-link mt-5">
              {L.agents.link}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <p className="agents__soon">{L.agents.soon}</p>
          </SplitHead>
          <div className="agents mt-12">
            <div className="agents__tilt">
              <Shot
                dark={agentsDark}
                light={agentsLight}
                alt={L.agents.shotAlt}
                crop={{ x: 0.17, y: 0, w: 0.83, h: 0.62 }}
                sizes="(min-width: 1024px) 1600px, 140vw"
                className="landing-frame"
              />
            </div>
            <AgentFeed
              title={L.agents.feed}
              now={L.agents.now}
              items={[
                { who: "Claude", what: L.agents.events.claudeDone },
                { who: "Codex", what: L.agents.events.codexLabel },
                { who: "Codex", what: L.agents.events.codexReview },
                { who: "Claude", what: L.agents.events.claudeCreate },
              ]}
            />
          </div>
        </Wrap>
      </section>

      {/* Finale (Bruinar): the call to action in a wide panel beside a
          card from the board, then the footer in one row over the wordmark */}
      <Finale
        footer={
          <>
            <span>© 2026 OSS House</span>
            <nav className="finale__links">
              <Link href={DEMO}>{L.nav.demo}</Link>
              <a href={REPO}>{L.footer.source}</a>
              <a href={`${REPO}/issues`}>{L.footer.issues}</a>
              <a href={`${REPO}/blob/main/LICENSE`}>{L.footer.license}</a>
            </nav>
            <div className="flex items-center gap-1">
              <LocaleToggle locale={locale} labels={t.components.language} />
              <ThemeToggle labels={t.components.theme} />
            </div>
          </>
        }
      >
        <div className="finale__copy">
          <h2 className="display finale__title">{L.close.title}</h2>
          <ul className="finale__chips">
            <li>{L.close.chips.mit}</li>
            <li>{L.close.chips.keyboard}</li>
            <li>{L.close.chips.realtime}</li>
          </ul>
          <div className="flex flex-wrap gap-3">
            <Link href={DEMO} className="btn btn-primary">
              {L.hero.cta}
              <kbd aria-hidden>↵</kbd>
            </Link>
            <a href={REPO} className="btn btn-line">
              <GithubMark />
              {L.hero.github}
            </a>
          </div>
        </div>
        {/* a card as the board draws it, just done by an agent */}
        <div className="finale__shot" aria-hidden>
          <div className="finale__task">
            <div className="finale__task-head">
              <span className="finale__check">
                <Check strokeWidth={3} />
              </span>
              <span className="num">OSS-12</span>
              <span className="finale__done">{L.close.done}</span>
            </div>
            <p>{L.close.task}</p>
            <LabelTag
              label={{
                id: "feature",
                workspaceId: "landing",
                name: L.close.label,
                color: "blue",
              }}
            />
          </div>
          <span className="finale__agent">
            <svg viewBox="0 0 16 16" aria-hidden>
              <path
                d="M2 1.5 14 7l-5.2 1.5L6.6 14z"
                fill="var(--label-orange)"
                stroke="var(--background)"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
            <span>Claude · MCP</span>
          </span>
        </div>
      </Finale>

      <EnterToContinue href={DEMO} />
    </main>
  );
}
