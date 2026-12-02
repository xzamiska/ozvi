/**
 * The board's route vocabulary for the widget and embeds: the same stops as apps/web/src/lib/route.ts and the
 * same shapes as StatusMark in apps/web/src/components/ozvi/route.tsx (hollow dotted, ring with a dot, half,
 * filled tick, seal, slashed), so a status reads the same here and on the board and never by colour alone.
 * Colour comes from the context (currentColor). marks.test.ts keeps ROUTE in step with the board.
 */

export const ROUTE = {
  idea: ["open", "planned", "in_progress", "shipped"],
  bug: ["new", "confirmed", "in_progress", "fixed", "verified"],
} as const;
export type Kind = keyof typeof ROUTE;
export type Shape = "wait" | "ack" | "work" | "done" | "seal" | "off";

/** Which shape the board draws for a status (unknown statuses: the first stop's, as on the board). */
export function shapeOf(kind: Kind, status: string): Shape {
  if (status === "declined" || status === "wont_fix") return "off";
  const i = (ROUTE[kind] as readonly string[]).indexOf(status);
  return i < 1 ? "wait" : status === "in_progress" ? "work" : i < 2 ? "ack" : kind === "bug" && i > 3 ? "seal" : "done";
}

// The <svg> sets fill="none" stroke="currentColor" stroke-width="1.5"; shapes override only what differs.
const RING = '<circle cx="8" cy="8" r="6.25"';
const tick = (d: string) => `<path d="${d}" stroke="var(--oz-surface,#fff)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`;
/** Inner SVG per shape; constant markup only (never user text). */
const SVG: Record<Shape, string> = {
  wait: RING + ' stroke-dasharray="2.6 1.9"/>',
  ack: RING + '/><circle cx="8" cy="8" r="1.65" fill="currentColor"/>',
  work: RING + '/><path d="M8 3.5a4.5 4.5 0 0 1 0 9z" fill="currentColor" stroke="none"/>',
  done: RING + ' fill="currentColor"/>' + tick("m5.4 8.1 1.8 1.8 3.5-3.6"),
  // Verified: a seal, not a circle, so it never reads as "Fixed" at 16 px.
  seal: '<path d="M8 .4l2.07 2.61 3.3-.38-.38 3.3L15.6 8l-2.61 2.07.38 3.3-3.3-.38L8 15.6l-2.07-2.61-3.3.38.38-3.3L.4 8l2.61-2.07-.38-3.3 3.3.38z" fill="currentColor" stroke-width=".8" stroke-linejoin="round"/>' + tick("m5.1 8 1.9 1.9 3.9-3.9"),
  off: RING + '/><path d="M4 12 12 4" stroke-linecap="round"/>',
};

/** The board's status mark, 16 px, decorative (the label next to it says the status). */
export const Mark = ({ kind, status }: { kind: Kind; status: string }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SVG[shapeOf(kind, status)] }} />
);
