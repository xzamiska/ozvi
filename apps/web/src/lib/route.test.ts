import { describe, expect, it } from "vitest";
import { statusSince } from "./route";

describe("statusSince", () => {
  const d = (s: string) => new Date(s);
  it("takes the latest move into the current status, whatever the event order", () => {
    const events = [
      { type: "status", at: d("2026-11-01"), status: "open" },
      { type: "status", at: d("2026-11-20"), status: "planned" },
      { type: "reply", at: d("2026-11-25") },
      { type: "status", at: d("2026-11-10"), status: "planned" },
    ];
    expect(statusSince(events, "planned")).toEqual(d("2026-11-20"));
    expect(statusSince(events, "open")).toEqual(d("2026-11-01"));
  });
  it("is null when nothing records the current status", () => {
    expect(statusSince([{ type: "status", at: d("2026-11-01"), status: "open" }], "shipped")).toBeNull();
  });
});
