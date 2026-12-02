"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { fadeClass, useScrollCue } from "./ScrollCue";
import { Button } from "@/components/ui/button";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * The section a page belongs to when its path does not say so: an item detail (/i/12) is an idea or a
 * bug, so its parent tab (Ideas / Bugs) stays active (QA 2026-11-20: the nav lost its active tab there).
 * The page renders <BoardSection>, the nav in the layout reads it; a tiny store because the layout
 * cannot see the page's data.
 */
let section: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function setSection(next: string | null) {
  if (section === next) return;
  section = next;
  for (const fn of listeners) fn();
}

/** Marks the current page as part of a board section ("ideas", "bugs", …) for the nav's active tab. */
export function BoardSection({ name }: { name: string }) {
  useEffect(() => { setSection(name); return () => setSection(null); }, [name]);
  return null;
}

/** Whether a tab is the current one: its own path, the new-report form of its kind, or the page's declared section. */
export function isActiveTab(tab: { href: string; match: string[]; newKind: boolean }, at: { path: string; slug: string; kind: string | null; section: string | null }): boolean {
  const { path, slug, kind } = at;
  if (tab.match.some((m) => path === m || path.startsWith(`${m}/`))) return true;
  if (path === `/${slug}/new`) return kind === "bug" ? tab.href === `/${slug}/bugs` : tab.newKind;
  return at.section !== null && tab.href === `/${slug}/${at.section}`;
}

/** Board sections. Underline tabs; on phones the row scrolls sideways under the brand. */
export function BoardNav({ slug, className, unanswered = null, inbox = null, sections }: {
  slug: string; className?: string;
  /** The enabled sections (lib/sections), in board order. */
  sections: readonly string[];
  /** Team only: reports waiting for a reply (null = not team, no tab). */
  unanswered?: number | null;
  /** Team only: items with news since the person last marked the inbox read (null = not team). */
  inbox?: number | null;
}) {
  const path = usePathname();
  const kind = useSearchParams().get("kind");
  const t = useTranslations("board.nav");
  // Phones: the row scrolls sideways. The current tab is scrolled into view, and a fade on the cut edge
  // says there is more (the team's "New" and "Unanswered" sat off-screen at 390 px with no hint). When a count
  // badge sits past the edge, a "more" button with a dot says so and scrolls there (QA 2026-11-20).
  const nav = useRef<HTMLElement>(null);
  const edges = useScrollCue(nav, path);
  const fade = fadeClass(edges);
  // The page's declared section (item detail), null on the server and on pages that do not declare one.
  const current = useSyncExternalStore(subscribe, () => section, () => null);
  const items = [
    ...(sections.includes("ideas") ? [{ href: `/${slug}/ideas`, label: t("ideas"), match: [`/${slug}/ideas`], newKind: true }] : []),
    ...(sections.includes("roadmap") ? [{ href: `/${slug}/roadmap`, label: t("roadmap"), match: [`/${slug}/roadmap`], newKind: false }] : []),
    ...(sections.includes("changelog") ? [{ href: `/${slug}/changelog`, label: t("changelog"), match: [`/${slug}/changelog`], newKind: false }] : []),
    ...(sections.includes("bugs") ? [{ href: `/${slug}/bugs`, label: t("bugs"), match: [`/${slug}/bugs`], newKind: false }] : []),
    ...(inbox !== null ? [{
      href: `/${slug}/inbox`, match: [`/${slug}/inbox`], newKind: false,
      label: (
        <span className="inline-flex items-center gap-1.5" title={t("inboxHint")}>
          {t("inbox")}
          {inbox > 0 && (
            <span data-badge role="img" className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand px-1 font-heading text-[11px] font-bold text-primary-foreground tabular-nums" data-num
              aria-label={t("inboxCount", { n: inbox })}>{inbox > 99 ? "99+" : inbox}</span>
          )}
        </span>
      ),
    }] : []),
    ...(unanswered !== null ? [{
      href: `/${slug}/unanswered`, match: [`/${slug}/unanswered`], newKind: false,
      label: (
        <span className="inline-flex items-center gap-1.5" title={t("unansweredHint")}>
          {t("unanswered")}
          {unanswered > 0 && (
            <span data-badge role="img" className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-st-ack/18 px-1 font-heading text-[11px] font-bold text-foreground tabular-nums ring-1 ring-st-ack/45 ring-inset" data-num
              aria-label={t("unansweredCount", { n: unanswered })}>{unanswered > 99 ? "99+" : unanswered}</span>
          )}
        </span>
      ),
    }] : []),
  ];
  return (
    <div className={cn("relative -mb-px min-w-0", className)}>
    <nav ref={nav} aria-label="Board" data-more={edges.right || undefined} className={cn("flex h-full items-stretch gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", fade)}>
      {items.map((it) => {
        const active = isActiveTab(it, { path, slug, kind, section: current });
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative inline-flex shrink-0 items-center px-2.5 text-[14.5px] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground sm:px-3",
              "after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent after:transition-colors sm:after:inset-x-3",
              active && "text-foreground after:bg-brand",
            )}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
    {edges.right && (
      // Sits on the faded edge; the dot = a count badge (New, Unanswered) is out of sight.
      <button type="button" aria-label={edges.hidden ? t("moreNew") : t("more")} title={edges.hidden ? t("moreNew") : t("more")}
        data-badge-hidden={edges.hidden || undefined}
        onClick={() => nav.current?.scrollBy({ left: nav.current.clientWidth * 0.7, behavior: "smooth" })}
        className="absolute inset-y-0 right-0 z-10 grid w-7 place-items-center text-muted-foreground hover:text-foreground">
        <ChevronRight aria-hidden className="size-4" />
        {edges.hidden && <span aria-hidden className="absolute top-2 right-0.5 size-2 rounded-full bg-brand ring-2 ring-surface" />}
      </button>
    )}
    </div>
  );
}

/** Header sign-in for visitors; hidden on the sign-in page itself. */
export function HeaderLogin({ slug, href }: { slug: string; href: string }) {
  const path = usePathname();
  const t = useTranslations("board.shell");
  if (path === `/${slug}/login` || path.startsWith(`/${slug}/login/`)) return null;
  return <Button asChild variant="outline" size="sm"><a href={href}>{t("signIn")}</a></Button>;
}
