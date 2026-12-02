import { describe, expect, it } from "vitest";
import { isActiveTab } from "./BoardNav";

const tab = (s: string, newKind = false) => ({ href: `/acme/${s}`, match: [`/acme/${s}`], newKind });
const at = (path: string, section: string | null = null, kind: string | null = null) => ({ path, slug: "acme", kind, section });

describe("board nav active tab", () => {
  it("keeps the parent tab active on an item detail page", () => {
    expect(isActiveTab(tab("bugs"), at("/acme/i/12", "bugs"))).toBe(true);
    expect(isActiveTab(tab("ideas", true), at("/acme/i/12", "bugs"))).toBe(false);
    expect(isActiveTab(tab("ideas", true), at("/acme/i/7", "ideas"))).toBe(true);
  });
  it("matches its own path and the new-report form of its kind", () => {
    expect(isActiveTab(tab("roadmap"), at("/acme/roadmap"))).toBe(true);
    expect(isActiveTab(tab("bugs"), at("/acme/new", null, "bug"))).toBe(true);
    expect(isActiveTab(tab("ideas", true), at("/acme/new"))).toBe(true);
    expect(isActiveTab(tab("ideas", true), at("/acme/i/7"))).toBe(false);
  });
});
