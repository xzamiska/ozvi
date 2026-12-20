"use client";

import { useEffect } from "react";
import { withoutParams } from "@/lib/one-time-params";

/**
 * Drops one-time query parameters from the address once the page has shown their banner (lib/one-time-params.ts).
 * history.replaceState, not router.replace: the router would render the page again without the parameter and
 * take the banner away while the person is still reading it.
 */
export function DropParams({ keys }: { keys: string[] }) {
  useEffect(() => {
    const next = withoutParams(window.location.href, keys);
    if (next) window.history.replaceState(window.history.state, "", next);
  }, [keys]);
  return null;
}
