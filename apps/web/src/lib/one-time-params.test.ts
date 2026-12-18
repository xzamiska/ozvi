import { describe, expect, it } from "vitest";
import { withoutParams } from "./one-time-params";

describe("withoutParams (one-time banners such as ‘Ďakujeme za platbu’)", () => {
  const keys = ["paid", "done"] as const;
  it("drops the one-time parameters and keeps the rest", () => {
    expect(withoutParams("https://ozvi.io/app/w/1/plan?paid=1", keys)).toBe("/app/w/1/plan");
    expect(withoutParams("https://ozvi.io/app/w/1/plan?i=quarter&done=canceled#plans", keys)).toBe("/app/w/1/plan?i=quarter#plans");
    expect(withoutParams("https://ozvi.io/app/w/1/plan?paid=1&checkout_id=x", keys)).toBe("/app/w/1/plan?checkout_id=x");
  });
  it("leaves an address without them alone", () => {
    expect(withoutParams("https://ozvi.io/app/w/1/plan?i=year", keys)).toBeNull();
  });
});
