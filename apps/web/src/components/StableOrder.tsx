"use client";

import { Children, Fragment, isValidElement, useRef, type ReactElement, type ReactNode } from "react";

/**
 * Keeps rows where the person saw them while they act on the list (QA 2026-11-20): a vote refreshes the page and
 * the server sends the rows sorted again, so the row jumped away under the pointer. Within one view (`view`: sort,
 * filter, page) rows keep their first order; rows that left are dropped and new ones go to the end. A new view
 * (or a reload) shows the server's order.
 */
export function StableOrder({ view, ids, children }: { view: string; ids: string[]; children: ReactNode }) {
  // Server-rendered rows arrive without their keys: `ids` names them, in the order of `children`.
  const rows = Children.toArray(children).filter(isValidElement) as ReactElement[];
  const keys = ids.slice(0, rows.length);
  const seen = useRef<{ view: string; keys: string[] } | null>(null);
  if (!seen.current || seen.current.view !== view) seen.current = { view, keys };
  else {
    const kept = seen.current.keys.filter((k) => keys.includes(k));
    seen.current = { view, keys: [...kept, ...keys.filter((k) => !kept.includes(k))] };
  }
  const byKey = new Map(rows.map((r, i) => [keys[i]!, r]));
  return <>{seen.current.keys.map((k) => <Fragment key={k}>{byKey.get(k)}</Fragment>)}</>;
}
