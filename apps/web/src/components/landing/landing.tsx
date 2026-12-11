import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Logo } from "@/components/logo";
import { DitherScene } from "@/components/scene/dither-scene";
import { type Locale, t } from "@/i18n/generated";
import { DATA_SOURCE } from "@/lib/data-source";
import { cn } from "@/lib/utils";
import { Cursor, Kbd } from "./bits";
import { CodePanel } from "./code-panel";
import { LandingHeader } from "./header";
import { HeroDemo } from "./hero-demo";
import { Story } from "./story";
import { AgentsStage, MoldStage, PointersStage } from "./story-visuals";
import "./landing.css";

const REPO = "https://github.com/opensoftwarehouse/oss-board";
const DEMO = "/oss-house/oss";

function GithubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8" />
    </svg>
  );
}

function Section({
  id,
  eyebrow,
  title,
  lead,
  children,
  className,
}: {
  id: string;
  eyebrow: string;
  title: string;
  lead: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("scroll-mt-24 py-16 md:py-24", className)}
    >
      <div className="mx-auto w-full max-w-[1100px] px-4 sm:px-6">
        <div className="mb-10 grid gap-4 md:grid-cols-2 md:items-end md:gap-12">
          <div>
            <span className="text-muted-foreground bg-foreground/5 mb-4 inline-flex rounded-full border px-3 py-1 text-xs">
              {eyebrow}
            </span>
            <h2
              id={`${id}-title`}
              className="display text-[clamp(1.875rem,1.2rem+2.6vw,3.25rem)] text-balance"
            >
              {title}
            </h2>
          </div>
          <p className="text-muted-foreground max-w-[46ch] text-pretty md:text-lg">
            {lead}
          </p>
        </div>
        {children}
      </div>
    </section>
  );
}

export function Landing({ locale }: { locale: Locale }) {
  const L = t.components.landing;
  const demoHref = DATA_SOURCE === "demo" ? DEMO : "/login";
  const links = [
    { id: "recursos", label: L.nav.features },
    { id: "ao-vivo", label: L.nav.live },
    { id: "agentes", label: L.nav.agents },
    { id: "teclado", label: L.nav.keyboard },
    { id: "codigo", label: L.nav.code },
    { id: "novidades", label: L.nav.updates },
  ];

  return (
    <div className="landing relative flex-1 overflow-x-clip">
      <a
        href="#conteudo"
        className="bg-background sr-only z-50 rounded-full border px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {L.nav.skip}
      </a>
      <LandingHeader
        locale={locale}
        demoHref={demoHref}
        language={t.components.language}
        theme={t.components.theme}
        labels={{
          label: L.nav.label,
          home: L.nav.home,
          signIn: L.nav.signIn,
          demo: L.nav.demo,
          menuOpen: L.nav.menuOpen,
          menuClose: L.nav.menuClose,
          links,
        }}
      />

      <main id="conteudo">
        {/* ---------------------------------------------------------- hero */}
        <section className="relative isolate overflow-hidden px-4 pt-36 pb-14 text-center sm:px-6 md:pt-48">
          <div aria-hidden className="landing-sky absolute inset-0 -z-10" />
          <div
            aria-hidden
            className="absolute inset-0 -z-10 [mask-image:linear-gradient(#000_40%,transparent)] opacity-60"
          >
            <DitherScene
              scenes={["orbit", "signal", "mesh", "topo"]}
              cell={5}
              fps={12}
              mask="none"
            />
          </div>
          <a
            href="#agentes"
            className="landing-rise bg-foreground/5 hover:bg-foreground/8 text-muted-foreground mx-auto mb-6 inline-flex max-w-full items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm transition-colors duration-150"
            style={{ "--i": 0 } as CSSProperties}
          >
            <span className="bg-foreground text-background rounded-full px-2 py-0.5 text-xs font-medium">
              {L.hero.chipTag}
            </span>
            <span className="truncate">{L.hero.chip}</span>
            <ArrowRight className="size-3.5 shrink-0" />
          </a>
          <h1
            className="display landing-title landing-rise mx-auto max-w-[15ch] text-[clamp(2.5rem,0.8rem+7.4vw,7.5rem)] leading-[0.98]"
            style={{ "--i": 1 } as CSSProperties}
          >
            {L.hero.title}
          </h1>
          <p
            className="landing-rise text-muted-foreground mx-auto mt-6 max-w-[52ch] text-pretty md:text-lg"
            style={{ "--i": 2 } as CSSProperties}
          >
            {L.hero.lead}
          </p>
          <div
            className="landing-rise mt-8 flex flex-wrap items-center justify-center gap-3"
            style={{ "--i": 3 } as CSSProperties}
          >
            <Link
              href={demoHref}
              className="btn btn-primary h-11 rounded-full px-6 text-base"
            >
              {L.hero.demo}
              <ArrowRight className="size-4" />
            </Link>
            <a
              href={REPO}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-line h-11 rounded-full px-6 text-base"
            >
              <GithubMark />
              {L.hero.github}
            </a>
          </div>
          <p
            className="landing-rise text-muted-foreground mt-4 text-sm"
            style={{ "--i": 4 } as CSSProperties}
          >
            {L.hero.note}
          </p>
        </section>

        <HeroDemo
          labels={{
            tabs: L.hero.tabs,
            board: L.hero.tabBoard,
            create: L.hero.tabCreate,
            agents: L.hero.tabAgents,
            keys: L.hero.tabKeys,
            caps: {
              board: L.hero.capBoard,
              create: L.hero.capCreate,
              agents: L.hero.capAgents,
              keys: L.hero.capKeys,
            },
            typed: L.hero.typed,
          }}
        />

        {/* ----------------------------------------------------- built with */}
        <div className="text-muted-foreground mx-auto flex max-w-[1100px] flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 pb-6 text-sm">
          <span>{L.built.label}</span>
          {["Next.js", "React", "Rust", "Axum", "Postgres", "MCP", "MIT"].map(
            (n) => (
              <span key={n} className="text-foreground/80 font-medium">
                {n}
              </span>
            ),
          )}
        </div>

        {/* ------------------------------------------------------- marquee */}
        <div aria-hidden className="overflow-hidden py-10 select-none md:py-16">
          {[false, true].map((outline) => (
            <div
              key={String(outline)}
              data-reverse={outline || undefined}
              className="landing-marquee"
            >
              {[0, 1].map((n) => (
                <span
                  key={n}
                  className={cn(
                    "display shrink-0 px-8 text-[clamp(3.5rem,1.5rem+9vw,10rem)] leading-[1.05] whitespace-nowrap uppercase",
                    outline && "landing-outline",
                  )}
                >
                  {Array.from({ length: 3 }, () => L.marquee).join(" — ")} —{" "}
                </span>
              ))}
            </div>
          ))}
        </div>
        <p className="sr-only">{L.marquee}</p>

        {/* ---------------------------------------------------------- story */}
        <Section
          id="como"
          eyebrow={L.story.eyebrow}
          title={L.story.title}
          lead={L.story.lead}
          className="pb-8"
        >
          <Story
            steps={[
              {
                key: "c",
                kicker: L.story.k1,
                title: L.story.t1,
                body: L.story.d1,
                visual: <MoldStage />,
              },
              {
                key: "t",
                kicker: L.story.k2,
                title: L.story.t2,
                body: L.story.d2,
                visual: <PointersStage />,
              },
              {
                key: "a",
                kicker: L.story.k3,
                title: L.story.t3,
                body: L.story.d3,
                visual: <AgentsStage />,
              },
            ]}
          />
        </Section>

        {/* ------------------------------------------------------- features */}
        <Section
          id="recursos"
          eyebrow={L.features.eyebrow}
          title={L.features.title}
          lead={L.features.lead}
        >
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {[
              { t: L.features.c1t, d: L.features.c1d, v: <MoldVisual /> },
              { t: L.features.c2t, d: L.features.c2d, v: <CursorsVisual /> },
              { t: L.features.c3t, d: L.features.c3d, v: <ToolsVisual /> },
              { t: L.features.c4t, d: L.features.c4d, v: <KeysVisual /> },
              { t: L.features.c5t, d: L.features.c5d, v: <VersionsVisual /> },
              { t: L.features.c6t, d: L.features.c6d, v: <StackVisual /> },
            ].map((c) => (
              <article
                key={c.t}
                className="landing-card bg-card flex flex-col rounded-2xl border"
              >
                <div
                  aria-hidden
                  className="grid h-40 place-items-center border-b p-4"
                >
                  {c.v}
                </div>
                <div className="p-5">
                  <h3 className="mb-1 font-medium tracking-tight">{c.t}</h3>
                  <p className="text-muted-foreground text-sm text-pretty">
                    {c.d}
                  </p>
                </div>
              </article>
            ))}
          </div>
          <dl className="mt-10 grid grid-cols-2 gap-y-6 border-t pt-8 md:grid-cols-4">
            {[
              [L.stats.s1v, L.stats.s1l],
              [L.stats.s2v, L.stats.s2l],
              [L.stats.s3v, L.stats.s3l],
              [L.stats.s4v, L.stats.s4l],
            ].map(([v, l]) => (
              <div key={l}>
                <dt className="display num text-4xl">{v}</dt>
                <dd className="text-muted-foreground mt-1 max-w-[20ch] text-sm">
                  {l}
                </dd>
              </div>
            ))}
          </dl>
        </Section>

        {/* ----------------------------------------------------------- forma */}
        <Section
          id="criar"
          eyebrow={L.forma.eyebrow}
          title={L.forma.title}
          lead={L.forma.lead}
        >
          <div className="landing-stage rounded-[28px] border p-4 md:p-8">
            <div className="bg-background/70 grid gap-px overflow-hidden rounded-2xl border backdrop-blur-md sm:grid-cols-2">
              {[
                ["C", L.forma.k1],
                ["Tab", L.forma.k2],
                ["Enter", L.forma.k3],
                ["Esc", L.forma.k4],
              ].map(([k, d]) => (
                <div
                  key={k}
                  className="bg-background/60 flex items-center gap-4 p-5"
                >
                  <Kbd>{k}</Kbd>
                  <span className="text-sm">{d}</span>
                </div>
              ))}
            </div>
            <p className="text-muted-foreground mt-4 text-sm">{L.forma.try}</p>
          </div>
        </Section>

        {/* ---------------------------------------------------------- ao vivo */}
        <Section
          id="ao-vivo"
          eyebrow={L.live.eyebrow}
          title={L.live.title}
          lead={L.live.lead}
        >
          <div className="landing-stage grid gap-4 rounded-[28px] border p-4 md:grid-cols-2 md:p-8">
            <div className="bg-background/70 relative flex min-h-64 flex-col justify-end overflow-hidden rounded-2xl border p-6 backdrop-blur-md">
              {/* decorative: three pointers drifting, each in its own shape */}
              <div aria-hidden className="absolute inset-0">
                {(
                  [
                    [
                      "Marina",
                      350,
                      "arrow",
                      "12%",
                      "14%",
                      "70px",
                      "46px",
                      "9s",
                      "0s",
                    ],
                    [
                      "Luan",
                      150,
                      "ring",
                      "52%",
                      "30%",
                      "-80px",
                      "50px",
                      "11s",
                      "-3s",
                    ],
                    [
                      "Caio",
                      55,
                      "dot",
                      "30%",
                      "58%",
                      "90px",
                      "-40px",
                      "10s",
                      "-6s",
                    ],
                  ] as const
                ).map(([name, h, shape, x, y, dx, dy, t, dl]) => (
                  <div
                    key={name}
                    className="landing-drift absolute"
                    style={
                      {
                        left: x,
                        top: y,
                        "--dx": dx,
                        "--dy": dy,
                        "--t": t,
                        "--dl": dl,
                      } as CSSProperties
                    }
                  >
                    <Cursor name={name} h={h} shape={shape} />
                  </div>
                ))}
              </div>
              <p className="text-muted-foreground relative text-sm">
                {L.live.a} · {L.live.b} · {L.live.c}
              </p>
            </div>
            <div className="bg-background/70 rounded-2xl border p-6 backdrop-blur-md">
              <p className="text-muted-foreground mb-3 text-xs">
                {L.live.events}
              </p>
              {[
                ["v41", "todo → in_progress", L.live.e1, true],
                ["v43", "review → done", L.live.e1, true],
                ["v42", "in_progress → review", L.live.e2, false],
              ].map(([v, w, s, ok]) => (
                <div
                  key={String(v)}
                  className="flex items-center justify-between border-b py-2.5 text-sm last:border-b-0"
                >
                  <span>
                    <span className="num text-muted-foreground mr-2">
                      {String(v)}
                    </span>
                    <span className="num">{String(w)}</span>
                  </span>
                  <span
                    className={cn(
                      "text-xs",
                      ok
                        ? "text-foreground"
                        : "text-muted-foreground line-through",
                    )}
                  >
                    {String(s)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* ----------------------------------------------------------- agentes */}
        <Section
          id="agentes"
          eyebrow={L.agents.eyebrow}
          title={L.agents.title}
          lead={L.agents.lead}
        >
          <div className="landing-stage grid gap-4 rounded-[28px] border p-4 md:grid-cols-5 md:p-8">
            <div className="bg-background/70 rounded-2xl border p-5 backdrop-blur-md md:col-span-3">
              <div className="text-muted-foreground mb-3 flex justify-between text-xs">
                <span className="num">.mcp.json</span>
                <span>Bearer token</span>
              </div>
              <pre className="num text-[0.8125rem] leading-7 [overflow-wrap:anywhere] whitespace-pre-wrap">
                <span className="text-muted-foreground">{L.agents.format}</span>
                {`
{ "mcpServers": { "oss": {
    "type": "http",
    "url": "https://<your-host>/api/mcp",
    "headers": { "Authorization": "Bearer oss_<your-token>" } } } }`}
              </pre>
              <p className="text-muted-foreground mt-4 border-t pt-4 text-sm">
                {L.agents.token}
              </p>
            </div>
            <div className="bg-background/70 rounded-2xl border p-5 backdrop-blur-md md:col-span-2">
              <p className="text-muted-foreground mb-3 text-xs">
                {L.agents.tools}
              </p>
              <ul className="grid gap-2.5">
                {[
                  ["list_projects", L.agents.t1],
                  ["list_tasks", L.agents.t2],
                  ["get_task", L.agents.t3],
                  ["create_task", L.agents.t4],
                  ["update_task", L.agents.t5],
                  ["move_task", L.agents.t6],
                  ["assign_task", L.agents.t7],
                ].map(([n, d]) => (
                  <li key={n} className="text-sm">
                    <code className="num bg-foreground/8 mr-2 rounded px-1.5 py-0.5 text-xs">
                      {n}
                    </code>
                    <span className="text-muted-foreground">{d}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="text-muted-foreground mt-4 max-w-[70ch] text-sm">
            {L.agents.hint}
          </p>
        </Section>

        {/* ----------------------------------------------------------- teclado */}
        <Section
          id="teclado"
          eyebrow={L.keyboard.eyebrow}
          title={L.keyboard.title}
          lead={L.keyboard.lead}
        >
          <div className="landing-stage rounded-[28px] border p-4 md:p-8">
            <ul className="bg-background/60 grid gap-px overflow-hidden rounded-2xl border backdrop-blur-md sm:grid-cols-2 lg:grid-cols-3">
              {[
                [["J", "K"], L.keyboard.jk],
                [["←", "→"], L.keyboard.arrows],
                [["1", "–", "5"], L.keyboard.digits],
                [["C"], L.keyboard.c],
                [["Enter"], L.keyboard.enter],
                [["⌘", "K"], L.keyboard.palette],
              ].map(([keys, d]) => (
                <li
                  key={String(d)}
                  className="bg-background/70 flex items-center gap-4 p-5"
                >
                  <span className="flex min-w-24 gap-1">
                    {(keys as string[]).map((k) =>
                      k === "–" ? (
                        <span key={k}>–</span>
                      ) : (
                        <Kbd key={k}>{k}</Kbd>
                      ),
                    )}
                  </span>
                  <span className="text-sm">{d as string}</span>
                </li>
              ))}
            </ul>
          </div>
        </Section>

        {/* ------------------------------------------------------------ codigo */}
        <Section
          id="codigo"
          eyebrow={L.code.eyebrow}
          title={L.code.title}
          lead={L.code.lead}
        >
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <CodePanel
                labels={{
                  source: L.code.source,
                  demoTitle: L.code.demoTitle,
                  apiTitle: L.code.apiTitle,
                  copy: L.code.copy,
                  copied: L.code.copied,
                }}
              />
            </div>
            <div className="md:col-span-7">
              <div className="grid gap-px overflow-hidden rounded-2xl border sm:grid-cols-2">
                {[
                  [L.code.p1t, L.code.p1d, false],
                  [L.code.p2t, L.code.p2d, false],
                  [L.code.p3t, L.code.p3d, false],
                  [L.code.p4t, L.code.p4d, true],
                ].map(([title, d, planned]) => (
                  <div key={String(title)} className="bg-card p-6">
                    <h3 className="mb-1 flex items-center gap-2 font-medium tracking-tight">
                      {String(title)}
                      {planned && (
                        <span className="text-muted-foreground rounded-full border px-2 py-0.5 text-[0.6875rem] font-normal">
                          {L.code.planned}
                        </span>
                      )}
                    </h3>
                    <p className="text-muted-foreground text-sm text-pretty">
                      {String(d)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Section>

        {/* --------------------------------------------------------- novidades */}
        <Section
          id="novidades"
          eyebrow={L.updates.eyebrow}
          title={L.updates.title}
          lead={L.updates.lead}
        >
          <ol className="border-t">
            {[
              ["2026-12-11", L.updates.e1t, L.updates.e1d, "ADR 0025"],
              ["2026-12-09", L.updates.e2t, L.updates.e2d, "ADR 0022 · 0023"],
              ["2026-12-09", L.updates.e3t, L.updates.e3d, "ADR 0024"],
              ["2026-12-07", L.updates.e4t, L.updates.e4d, "ADR 0016"],
              ["2026-12-07", L.updates.e5t, L.updates.e5d, "ADR 0014 · 0015"],
            ].map(([date, title, d, adr]) => (
              <li
                key={`${date}${title}`}
                className="grid gap-1 border-b py-5 md:grid-cols-[9rem_1fr_auto] md:gap-8"
              >
                <time className="num text-muted-foreground text-sm">
                  {date}
                </time>
                <div>
                  <h3 className="font-medium tracking-tight">{title}</h3>
                  <p className="text-muted-foreground mt-1 text-sm text-pretty">
                    {d}
                  </p>
                </div>
                <span className="num text-muted-foreground text-xs md:pt-1">
                  {adr}
                </span>
              </li>
            ))}
          </ol>
        </Section>

        {/* --------------------------------------------------------------- cta */}
        <section className="relative isolate overflow-hidden px-4 py-28 text-center sm:px-6 md:py-44">
          <div
            aria-hidden
            className="landing-sky absolute inset-0 -z-10 [transform:scaleY(-1)]"
          />
          <div
            aria-hidden
            className="absolute inset-0 -z-10 [mask-image:linear-gradient(transparent,#000_60%)] opacity-50"
          >
            <DitherScene
              scenes={["mesh", "signal"]}
              cell={5}
              fps={10}
              mask="none"
              interactive={false}
            />
          </div>
          <Logo animate={false} className="mx-auto mb-8 [--h:2.5rem]" />
          <h2 className="display mx-auto max-w-[18ch] text-[clamp(2rem,1rem+4vw,4rem)] text-balance">
            {L.cta.title}
          </h2>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={demoHref}
              className="btn btn-primary h-11 rounded-full px-6 text-base"
            >
              {L.cta.demo}
              <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/login"
              className="btn btn-line h-11 rounded-full px-6 text-base"
            >
              {L.cta.signIn}
            </Link>
          </div>
        </section>
      </main>

      {/* ---------------------------------------------------------- footer */}
      <footer className="border-t px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-[1100px] gap-10 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <Logo animate={false} className="mb-4 [--h:1.375rem]" />
            <p className="text-muted-foreground max-w-[34ch] text-sm text-pretty">
              {L.footer.tagline}
            </p>
          </div>
          <FooterCol title={L.footer.product}>
            <a href={`#${links[1].id}`}>{L.nav.live}</a>
            <a href="#agentes">{L.nav.agents}</a>
            <a href="#teclado">{L.nav.keyboard}</a>
          </FooterCol>
          <FooterCol title={L.footer.project}>
            <a
              href={REPO}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1"
            >
              GitHub <ArrowUpRight className="size-3.5" />
            </a>
            <a href="#codigo">{L.footer.license}</a>
            <a href="#novidades">{L.nav.updates}</a>
          </FooterCol>
          <FooterCol title={L.footer.account}>
            <Link href="/login">{L.nav.signIn}</Link>
            <Link href={demoHref}>{L.cta.demo}</Link>
          </FooterCol>
        </div>
        <div className="text-muted-foreground mx-auto mt-10 flex max-w-[1100px] justify-between border-t pt-6 text-sm">
          <span>{L.footer.copyright}</span>
          <span>{L.footer.license}</span>
        </div>
      </footer>
    </div>
  );
}

function FooterCol({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div>
      <h3 className="text-muted-foreground mb-3 text-xs">{title}</h3>
      <div className="flex flex-col gap-2 text-sm [&_a]:hover:underline">
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------ feature card visuals */
function MoldVisual() {
  return (
    <div className="w-full max-w-[15rem] rounded-xl border border-dashed p-3">
      <div className="bg-foreground/15 mb-2 h-2 w-3/4 rounded-full" />
      <div className="flex gap-1.5">
        {["w-12", "w-10", "w-8"].map((w) => (
          <span
            key={w}
            className={cn("h-4 rounded-full border border-dashed", w)}
          />
        ))}
      </div>
    </div>
  );
}
function CursorsVisual() {
  return (
    <div className="flex flex-col items-start gap-2">
      <Cursor name="Marina" h={350} shape="arrow" />
      <Cursor name="Claude · @di0rio" h={295} shape="arrow" />
      <Cursor name="Luan" h={150} shape="ring" />
    </div>
  );
}
function ToolsVisual() {
  return (
    <div className="num w-full max-w-[16rem] space-y-1.5 text-xs">
      {["move_task", "create_task", "assign_task", "update_task"].map((n) => (
        <div
          key={n}
          className="bg-foreground/5 flex justify-between rounded-md px-2 py-1"
        >
          <b className="font-medium">{n}</b>
          <span className="text-muted-foreground">ok</span>
        </div>
      ))}
    </div>
  );
}
function KeysVisual() {
  return (
    <div className="flex items-center gap-1.5">
      {["J", "J", "3", "C"].map((k, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: repeated static keys
        <Kbd key={i}>{k}</Kbd>
      ))}
    </div>
  );
}
function VersionsVisual() {
  return (
    <div className="num w-full max-w-[14rem] space-y-1.5 text-xs">
      {[
        ["v41", "ok"],
        ["v43", "ok"],
        ["v42", "dropped"],
      ].map(([v, s]) => (
        <div
          key={v}
          className="bg-foreground/5 flex justify-between rounded-md px-2 py-1"
        >
          <span>{v}</span>
          <span
            className={s === "ok" ? "" : "text-muted-foreground line-through"}
          >
            {s}
          </span>
        </div>
      ))}
    </div>
  );
}
function StackVisual() {
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {["Next.js", "Rust", "Postgres", "MCP", "MIT"].map((n) => (
        <span key={n} className="rounded-full border px-2.5 py-1 text-xs">
          {n}
        </span>
      ))}
    </div>
  );
}
