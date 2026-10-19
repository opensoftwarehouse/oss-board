import { Fragment, type ReactNode } from "react";

// A deliberately small markdown renderer for task descriptions: headings,
// lists, fenced code, paragraphs, and inline code, bold, italic and links. It
// builds React elements (never HTML strings), so there is nothing to inject.

const INLINE =
  /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))/g;

export function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0;
    if (index > last) out.push(text.slice(last, index));
    const [token] = match;
    if (token.startsWith("`")) {
      out.push(
        <code key={key++} className="bg-foreground/8 px-1 text-[0.85em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**")) {
      out.push(<strong key={key++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*")) {
      out.push(<em key={key++}>{token.slice(1, -1)}</em>);
    } else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      const href = link?.[2] ?? "";
      if (link && /^https?:\/\//i.test(href)) {
        out.push(
          <a
            key={key++}
            href={href}
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-2"
          >
            {link[1]}
          </a>,
        );
      } else {
        out.push(token);
      }
    }
    last = index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    if (line.startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```"))
        code.push(lines[i++]);
      i++;
      blocks.push(
        <pre
          key={key++}
          className="overflow-x-auto bg-foreground/6 p-3 text-[0.8125rem]"
        >
          <code>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const size = ["text-lg", "text-base", "text-sm"][heading[1].length - 1];
      blocks.push(
        <p key={key++} className={`font-semibold tracking-tight ${size}`}>
          {renderInline(heading[2])}
        </p>,
      );
      i++;
      continue;
    }

    const bullet = /^\s*[-*]\s+/;
    const numbered = /^\s*\d+\.\s+/;
    if (bullet.test(line) || numbered.test(line)) {
      const ordered = numbered.test(line);
      const re = ordered ? numbered : bullet;
      const items: string[] = [];
      while (i < lines.length && re.test(lines[i])) {
        items.push(lines[i++].replace(re, ""));
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List
          key={key++}
          className={`ml-5 space-y-1 ${ordered ? "list-decimal" : "list-disc"}`}
        >
          {items.map((item, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static, derived list
            <li key={n}>{renderInline(item)}</li>
          ))}
        </List>,
      );
      continue;
    }

    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith("```") &&
      !/^#{1,3}\s/.test(lines[i]) &&
      !bullet.test(lines[i]) &&
      !numbered.test(lines[i])
    ) {
      paragraph.push(lines[i++]);
    }
    blocks.push(
      <p key={key++}>
        {paragraph.map((text, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static, derived list
          <Fragment key={n}>
            {n > 0 && <br />}
            {renderInline(text)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return (
    <div className="space-y-3 text-[0.8125rem] leading-relaxed">{blocks}</div>
  );
}
