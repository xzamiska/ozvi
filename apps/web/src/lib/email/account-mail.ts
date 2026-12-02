import { schema, type Db, type Tx } from "@ozvi/db";
import { eq } from "drizzle-orm";
import { sendNow } from "./worker";

/**
 * Workspace and account mail in `account_emails` (ADR-0007, amended): the outbox for what is not one board's
 * notification. Two ways in:
 * - `queueAccountMail`: queued in the caller's transaction, sent by the worker with retries (billing notices);
 *   `dedupeKey` makes a repeated cause (the same webhook delivered twice) insert nothing.
 * - `sendAndLog`: sent at once like before (sign-in codes, invitations: the person waits for them) and logged.
 *   These carry a secret (a code, a sign-in or invitation link), so only the safe subject is stored, no body:
 *   the Delivery log is readable by everyone in the workspace.
 */

const { accountEmails, projects } = schema;

export interface QueuedMail {
  workspaceId: string; to: string; kind: string; subject: string; html: string; text: string; dedupeKey: string;
}

/** Inserts the mails that are not there yet; returns how many were new. */
export async function queueAccountMail(tx: Db | Tx, mails: QueuedMail[]): Promise<number> {
  if (mails.length === 0) return 0;
  const rows = await tx.insert(accountEmails).values(mails).onConflictDoNothing({ target: accountEmails.dedupeKey }).returning({ id: accountEmails.id });
  return rows.length;
}

export interface LoggedMail {
  to: string; fromName: string; kind: string; subject: string; html: string; text: string;
  /** What the log keeps as the subject (without a code); defaults to `subject`. */
  logSubject?: string;
  workspaceId?: string | null;
  /** A board's sign-in code: the workspace is looked up from it. */
  projectId?: string | null;
}

/**
 * Sends now (`sendNow`, same result and errors) and writes the outcome to the log: sent, skipped (no mail
 * transport configured) or failed (the error is rethrown after logging). A log write that fails never fails the send.
 */
export async function sendAndLog(db: Db, m: LoggedMail, send: typeof sendNow = sendNow): Promise<boolean> {
  let sent = false;
  let error: unknown = null;
  try { sent = await send({ to: m.to, fromName: m.fromName, subject: m.subject, html: m.html, text: m.text, kind: m.kind }); }
  catch (e) { error = e; }
  try {
    let workspaceId = m.workspaceId ?? null;
    if (!workspaceId && m.projectId) {
      const [p] = await db.select({ w: projects.workspaceId }).from(projects).where(eq(projects.id, m.projectId));
      workspaceId = p?.w ?? null;
    }
    const now = new Date();
    await db.insert(accountEmails).values({
      workspaceId, projectId: m.projectId ?? null, to: m.to, kind: m.kind, subject: m.logSubject ?? m.subject,
      status: error ? "failed" : sent ? "sent" : "skipped", attempts: 1, sendAfter: now, sentAt: sent ? now : null,
      lastError: error ? String(error).slice(0, 500) : sent ? null : "no mail transport (SMTP_URL / ECOMAIL_API_KEY)",
    });
  } catch (e) { console.error("[ozvi] account mail log", e); }
  if (error) throw error;
  return sent;
}
