import { describe, expect, it } from "vitest";
import { linkState } from "./link-state";

describe("linkState", () => {
  it("an open issue is open, whatever closedAt says", () => {
    expect(linkState("open", null)).toBe("open");
    expect(linkState("open", new Date())).toBe("open");
  });
  it("closed with a close date is done, closed without one was closed as not planned", () => {
    expect(linkState("closed", new Date("2026-11-30T10:00:00Z"))).toBe("done");
    expect(linkState("closed", "2026-11-30T10:00:00Z")).toBe("done");
    expect(linkState("closed", null)).toBe("notPlanned");
  });
});
