/* Client-safe (no database imports): used by the new-project form. */
/** Names compared the way people read them: case, accents and extra spaces don't make a different name. */
const plainName = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLocaleLowerCase("sk");

/**
 * A project in the same workspace already called this (shown as a hint while creating one, never blocking:
 * names may repeat, the board address is what is unique).
 */
export function sameNameProject<P extends { name: string }>(name: string, projects: P[]): P | null {
  const n = plainName(name);
  return n.length < 2 ? null : projects.find((p) => plainName(p.name) === n) ?? null;
}
