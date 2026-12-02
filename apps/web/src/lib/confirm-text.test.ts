import { describe, expect, it } from "vitest";
import { typedMatches } from "./confirm-text";

describe("typedMatches (delete project / workspace confirmation)", () => {
  it("asks for the name: exact, extra spaces and Unicode composition do not matter", () => {
    expect(typedMatches("Môj priestor", "Môj priestor")).toBe(true);
    expect(typedMatches("  Môj   priestor ", "Môj priestor")).toBe(true);
    // "ô" typed as o + combining circumflex (some keyboards, pasted text) is the same name.
    expect(typedMatches("Môj priestor", "Môj priestor")).toBe(true);
  });

  it("refuses anything else: a prefix, another case, the slug, or an empty name", () => {
    expect(typedMatches("Môj", "Môj priestor")).toBe(false);
    expect(typedMatches("môj priestor", "Môj priestor")).toBe(false);
    expect(typedMatches("moj-priestor", "Môj priestor")).toBe(false);
    expect(typedMatches("", "  ")).toBe(false);
  });
});
