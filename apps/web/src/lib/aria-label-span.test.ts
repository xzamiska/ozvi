/**
 * aria-label is not allowed on a plain <span> (role generic): screen readers may ignore it, so the count or state
 * it names is lost (QA audit 20 Nov 2026). A labelled span needs a role (e.g. role="img" for a badge or an icon
 * with a number), or the text belongs in a visually hidden span instead.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = new URL("..", import.meta.url).pathname;

function tsx(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) tsx(p, out);
    else if (e.name.endsWith(".tsx")) out.push(p);
  }
  return out;
}

/** Opening <span …> tags (attributes may span lines and hold {expressions}) that carry aria-label but no role. */
function labelledSpans(source: string): string[] {
  const out: string[] = [];
  const re = /<span\b((?:[^>{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*)>/g;
  for (const m of source.matchAll(re)) {
    const attrs = m[1]!;
    if (/\saria-label=/.test(attrs) && !/\srole=/.test(attrs)) out.push(attrs.replace(/\s+/g, " ").trim().slice(0, 120));
  }
  return out;
}

describe("aria-label on <span>", () => {
  it("the scanner finds a labelled span and accepts one with a role", () => {
    expect(labelledSpans(`<span className="x" aria-label={t("n", { n: 2 })}>2</span>`)).toHaveLength(1);
    expect(labelledSpans(`<span role="img" aria-label="2 comments">2</span>`)).toHaveLength(0);
    expect(labelledSpans(`<span aria-hidden>2</span>`)).toHaveLength(0);
  });
  it("no component puts aria-label on a span without a role", () => {
    const bad = tsx(ROOT).flatMap((f) => labelledSpans(readFileSync(f, "utf8")).map((a) => `${f.slice(ROOT.length)}: <span ${a}>`));
    expect(bad).toEqual([]);
  });
});
