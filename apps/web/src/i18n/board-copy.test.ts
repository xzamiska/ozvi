/** Copy rules for the public board that a reviewer would otherwise only catch by reading every locale. */
import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { LOCALES } from "./locales";
import { MESSAGES } from "./messages";

const tr = (locale: (typeof LOCALES)[number], ns: string) => createTranslator({ locale, messages: MESSAGES[locale], namespace: ns as never }) as unknown as (k: string, v?: Record<string, string>) => string;

describe("board copy", () => {
  it("a status note on an idea does not talk about a bug report", () => {
    const report = { sk: /hlásen/, cs: /hlášen/, pl: /zgłosz/, en: /report/, de: /Meldung/, hu: /bejelent/ } as const;
    for (const locale of LOCALES) {
      const t = tr(locale, "forms.team");
      for (const key of ["noteHint", "noteNoMail"]) {
        expect(t(key, { kind: "idea" })).not.toMatch(report[locale]);
        expect(t(key, { kind: "bug" })).toMatch(report[locale]);
      }
    }
  });
});

describe("sign-in labels", () => {
  it("links and buttons say the action in the infinitive, like every other sign-in button", () => {
    for (const locale of ["sk", "cs"] as const) {
      const button = MESSAGES[locale].board.shell.signIn;
      expect(MESSAGES[locale].forms.vote.signInShort).toBe(button);
      expect(MESSAGES[locale].board.gate.signIn).toBe(button);
    }
  });
});
