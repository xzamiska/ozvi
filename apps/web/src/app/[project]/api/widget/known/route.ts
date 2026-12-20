import type { NextRequest } from "next/server";
import { translator } from "@/i18n/messages";
import { matchKnown } from "@/lib/known-issues";
import { allow, RateLimitError, waitFor } from "@/lib/ratelimit";
import { readProject, widgetPreflight, widgetRead } from "@/lib/widget-api";

type P = { params: Promise<{ project: string }> };

export async function OPTIONS(req: NextRequest, { params }: P) {
  return widgetPreflight(req, (await params).project);
}

/**
 * GET ?q=&lang= — open known issues (ADR-0015 phase 3) similar to the title a person is typing in the widget's
 * bug form. Only the public title and note the team wrote, matched on those alone (lib/known-issues.ts), and
 * only for a signed-in person, like the board's own suggestions.
 */
export async function GET(req: NextRequest, { params }: P) {
  const r = await widgetRead(req, (await params).project, "bugs");
  if (!r.ok) return r.res;
  const { project, user, locale } = r;
  if (!user) return r.json({ error: translator(locale, "widget")("who") }, 401);
  if (!allow("similar", `known:${project.id}:${user.id}`)) return r.json({ error: new RateLimitError(locale, waitFor(["similar", `known:${project.id}:${user.id}`])).message }, 429);
  const q = req.nextUrl.searchParams.get("q")?.trim().slice(0, 200) ?? "";
  if (q.length < 3) return r.json({ known: [] });
  const rows = await readProject(project, (tx) => matchKnown(tx, q));
  return r.json({ known: rows.map((k) => ({ number: k.number, title: k.title, body: k.body, affected: k.affected })) });
}
