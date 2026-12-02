/**
 * Example addresses in the admin are neutral (QA audit 20 Nov 2026: the admin suggested a real customer's app
 * address). Examples use example.com.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOCALES } from "./locales";
import { MESSAGES } from "./messages";

describe("example addresses in the admin", () => {
  for (const locale of LOCALES) {
    it(`${locale}: the allowed-origins hint uses app.example.com`, () => {
      const hint = (MESSAGES[locale] as unknown as { admin: { settings: { project: { originsHint: string } } } }).admin.settings.project.originsHint;
      expect(hint).toContain("https://app.example.com");
    });
  }
  it("the login URL and origins placeholders use app.example.com", () => {
    const src = readFileSync(new URL("../components/AdminForms.tsx", import.meta.url), "utf8");
    const placeholders = [...src.matchAll(/placeholder="(https:\/\/[^"]+)"/g)].map((m) => new URL(m[1]!).hostname);
    expect(placeholders.length).toBeGreaterThanOrEqual(2);
    for (const host of placeholders) expect(host.endsWith("example.com"), host).toBe(true);
  });
});
