import { describe, expect, it } from "vitest";
import { ROUTE as BOARD_ROUTE, stopIndex, toneOf } from "../../../apps/web/src/lib/route";
import { ROUTE, shapeOf } from "./marks";

/** The widget and embeds draw the board's status shapes (components/ozvi/route.tsx StatusMark) on the board's stops. */
describe("status marks", () => {
  it("use the board's stops", () => {
    expect(ROUTE).toEqual(BOARD_ROUTE);
  });

  it("give every status the board's shape", () => {
    for (const kind of ["idea", "bug"] as const) {
      for (const status of [...ROUTE[kind], "declined", "wont_fix", "unknown"]) {
        const tone = toneOf(kind, status);
        const seal = kind === "bug" && stopIndex(kind, status) === ROUTE.bug.length - 1;
        expect(shapeOf(kind, status), `${kind}/${status}`).toBe(seal ? "seal" : tone);
      }
    }
    expect(["open", "planned", "in_progress", "shipped", "declined"].map((s) => shapeOf("idea", s))).toEqual(["wait", "ack", "work", "done", "off"]);
  });
});
