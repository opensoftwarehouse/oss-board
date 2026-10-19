import type { Project } from "./types";

/** "OSS-12" -> { key: "OSS", number: 12 }, or null when it is not a task id. */
export function parseIdentifier(
  value: string,
): { key: string; number: number } | null {
  const match = /^([A-Za-z][A-Za-z0-9]*)-(\d+)$/.exec(value.trim());
  if (!match) return null;
  return { key: match[1].toUpperCase(), number: Number(match[2]) };
}

export function formatIdentifier(
  project: Pick<Project, "key">,
  number: number,
) {
  return `${project.key}-${number}`;
}
