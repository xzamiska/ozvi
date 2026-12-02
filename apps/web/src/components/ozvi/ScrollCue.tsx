"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { cn } from "@/lib/utils";

/** Width of the faded edge, px (also how far in a badge counts as "hidden" under it). */
export const FADE = 28;

/**
 * A row that scrolls sideways on phones: scrolls the current item (`[aria-current]`) into view, and reports
 * which edges are cut so the caller can fade them (the team's tabs and filters sat off-screen with no hint).
 * `key` re-runs it (e.g. the path). `hidden` = a `[data-badge]` inside sits past the right edge or under its fade.
 */
export function useScrollCue(ref: RefObject<HTMLElement | null>, key: unknown) {
  const [edges, setEdges] = useState({ left: false, right: false, hidden: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      const limit = el.getBoundingClientRect().right - (right ? FADE : 0);
      const hidden = [...el.querySelectorAll<HTMLElement>("[data-badge]")].some((b) => b.getBoundingClientRect().right > limit + 1);
      setEdges((e) => (e.left === el.scrollLeft > 2 && e.right === right && e.hidden === hidden ? e : { left: el.scrollLeft > 2, right, hidden }));
    };
    const current = el.querySelector<HTMLElement>("[aria-current]:not([aria-current=false])");
    if (current && (current.offsetLeft < el.scrollLeft + FADE || current.offsetLeft + current.offsetWidth > el.scrollLeft + el.clientWidth - FADE)) {
      el.scrollLeft = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2;
    }
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { el.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [ref, key]);
  return edges;
}

/** Mask classes fading the cut edges (theme-neutral: a mask, not a colour overlay). */
export function fadeClass(edges: { left: boolean; right: boolean }) {
  return edges.left && edges.right ? "[mask-image:linear-gradient(to_right,transparent,#000_28px,#000_calc(100%-28px),transparent)]"
    : edges.right ? "[mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]"
    : edges.left ? "[mask-image:linear-gradient(to_right,transparent,#000_28px)]" : "";
}

/** Link-based segmented control (Segments) with the same cue: current segment in view, cut edges faded. */
export function SegmentRow({ label, items, className }: {
  label: string; items: { href: string; label: React.ReactNode; active: boolean }[]; className?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  const edges = useScrollCue(row, items.map((i) => `${i.href}${i.active}`).join());
  return (
    <div ref={row} role="group" aria-label={label} data-more={edges.right || undefined}
      className={cn("inline-flex h-9 max-w-full shrink-0 items-center overflow-x-auto rounded-lg border bg-surface p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", fadeClass(edges), className)}>
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          aria-current={it.active ? "true" : undefined}
          className={cn(
            "inline-flex h-full shrink-0 items-center rounded-md px-2.5 text-[13.5px] sm:px-3 font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
            it.active && "bg-foreground text-surface hover:text-surface",
          )}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}
