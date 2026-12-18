import { describe, expect, it } from "vitest";
import { allow, LIMITS, RateLimitError, waitFor } from "./ratelimit";

describe("rate limit", () => {
  it("blocks after max and recovers after the window", () => {
    const t = 1_000_000;
    for (let i = 0; i < LIMITS.item.max; i++) expect(allow("item", "u1", t)).toBe(true);
    expect(allow("item", "u1", t)).toBe(false);
    expect(allow("item", "u2", t)).toBe(true);
    expect(allow("item", "u1", t + LIMITS.item.windowMs + 1)).toBe(true);
  });

  it("says how long to wait: the longest of the limits that are full, in minutes", () => {
    const now = Date.now();
    expect(waitFor(["itemBurst", "w1"])).toBe(0);
    for (let i = 0; i < LIMITS.itemBurst.max; i++) allow("itemBurst", "w1", now);
    const wait = waitFor(["item", "w1"], ["itemBurst", "w1"]);
    expect(wait).toBeGreaterThan(LIMITS.itemBurst.windowMs / 1000 - 5);
    expect(wait).toBeLessThanOrEqual(LIMITS.itemBurst.windowMs / 1000);
    expect(new RateLimitError("sk", wait).message).toBe("Príliš veľa akcií za krátky čas. Skúste to znova o 2 min.");
    expect(new RateLimitError("en", 20).message).toBe("Too many actions in a short time. Try again in 1 min.");
    expect(new RateLimitError("sk").message).toBe("Príliš veľa akcií za krátky čas. Skúste to prosím o chvíľu.");
  });
});
