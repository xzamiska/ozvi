import { schema, type Db, type PlanName, type Tx } from "@ozvi/db";
import { and, asc, eq } from "drizzle-orm";
import { DEFAULT_LOCALE, isLocale, LOCALE_TAG, type Locale } from "@/i18n/locales";
import { translator } from "@/i18n/messages";
import { queueAccountMail } from "./email/account-mail";
import { ozviMailTheme, renderMail } from "./email/render";
import { publicUrl } from "./email/url";

/**
 * E-mails to every owner of a workspace when its subscription changes in a way they must know about:
 * a payment failed, the subscription was cancelled (with the day the plan ends), or it ended and the workspace
 * is on Free now. Queued in account_emails (ADR-0007) from applyCreemEvent, one per Creem event and owner.
 */

export type BillingNotice = "payment_failed" | "cancelled" | "ended";
const PLAN_NAME: Record<string, string> = { pro: "Pro", studio: "Studio" };
const paid = (p: string) => p === "pro" || p === "studio";

/**
 * Which notice a change of plan/status calls for, if any. Only transitions count: a second "past_due" or
 * "scheduled_cancel" event for the same state (Creem retries, the console's own change confirmed by the webhook)
 * sends nothing again.
 */
export function billingNotice(before: { plan: string; planStatus: string | null }, after: { plan: PlanName; status: string }): BillingNotice | null {
  if (paid(before.plan) && after.plan === "free") return "ended";
  if (!paid(after.plan)) return null;
  if (after.status === "past_due" && before.planStatus !== "past_due") return "payment_failed";
  if (after.status === "scheduled_cancel" && before.planStatus !== "scheduled_cancel") return "cancelled";
  return null;
}

export function billingMail(notice: BillingNotice, ws: { id: string; name: string }, plan: string, periodEnd: Date | null, locale: Locale) {
  const t = translator(locale, "account");
  const p = PLAN_NAME[plan] ?? plan;
  const date = periodEnd ? periodEnd.toLocaleDateString(LOCALE_TAG[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : null;
  const vars = { ws: ws.name, plan: p, date: date ?? "" };
  const key = notice === "payment_failed" ? "failed" : notice;
  const body = notice === "cancelled" && !date ? t("billingMail.cancelledBodyNoDate", vars) : t(`billingMail.${key}Body`, vars);
  return renderMail({
    subject: t(`billingMail.${key}Subject`, vars),
    summary: "",
    heading: t(`billingMail.${key}Heading`, vars),
    paragraphs: [body, t(`billingMail.${key}What`, vars)],
    cta: { label: t(`billingMail.${key}Cta`), href: `${publicUrl().replace(/\/$/, "")}/app/w/${ws.id}/plan` },
    fine: [t("billingMail.owners", vars)],
  }, ozviMailTheme(), "Ozvi", null, locale);
}

/** Kind of the mail in account_emails and the Delivery log. */
export const billingKind = (n: BillingNotice) => `billing_${n}`;

/**
 * Queues the notice for every owner (in the caller's transaction). `eventId` makes it idempotent: the same webhook
 * delivered again inserts nothing (dedupe key per event and owner). Returns how many mails were queued.
 */
export async function queueBillingNotice(tx: Db | Tx, notice: BillingNotice, ws: { id: string; name: string }, plan: string, periodEnd: Date | null, eventId: string): Promise<number> {
  const owners = await tx.select({ id: schema.accounts.id, email: schema.accounts.email }).from(schema.workspaceMembers)
    .innerJoin(schema.accounts, eq(schema.accounts.id, schema.workspaceMembers.accountId))
    .where(and(eq(schema.workspaceMembers.workspaceId, ws.id), eq(schema.workspaceMembers.role, "owner")));
  if (owners.length === 0) return 0;
  // Accounts have no language of their own: the workspace's first board's language, like the usage alerts.
  const [board] = await tx.select({ locale: schema.projects.defaultLocale }).from(schema.projects)
    .where(eq(schema.projects.workspaceId, ws.id)).orderBy(asc(schema.projects.createdAt)).limit(1);
  const locale: Locale = board && isLocale(board.locale) ? board.locale : DEFAULT_LOCALE;
  const mail = billingMail(notice, ws, plan, periodEnd, locale);
  return queueAccountMail(tx, owners.map((o) => ({
    workspaceId: ws.id, to: o.email, kind: billingKind(notice), subject: mail.subject, html: mail.html, text: mail.text,
    dedupeKey: `creem:${eventId}:${o.id}`,
  })));
}
