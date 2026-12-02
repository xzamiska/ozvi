/**
 * One-time notices travel in the query (?paid=1 after the checkout, ?done=… after a plan change): the page shows
 * the banner for that visit, then the address loses the parameter, so a refresh, a bookmark or coming back later
 * does not thank for the payment again. Returns the address without `keys`, or null when there is nothing to drop.
 */
export function withoutParams(href: string, keys: readonly string[]): string | null {
  const url = new URL(href);
  if (!keys.some((k) => url.searchParams.has(k))) return null;
  for (const k of keys) url.searchParams.delete(k);
  return url.pathname + (url.search === "?" ? "" : url.search) + url.hash;
}
