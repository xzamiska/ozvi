/**
 * A linked tracker issue in plain words. GitHub closes an issue either as completed or as "not planned";
 * lib/github.ts stores closedAt only for a completed one, so closed without closedAt = closed as not planned.
 */
export type LinkState = "open" | "done" | "notPlanned";

export function linkState(state: string, closedAt: Date | string | null | undefined): LinkState {
  if (state !== "closed") return "open";
  return closedAt ? "done" : "notPlanned";
}
