"use server";

import { noStatsCookie } from "./analytics";
import { schema } from "@ozvi/db";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { APP_COOKIE, appCookie, getAccount } from "./account";
import { requestLocale } from "@/i18n/server";
import { getTranslations } from "next-intl/server";
import { syncBoardNames } from "./board-names";
import { db } from "./db";
import { logActivity, who } from "./activity";
import { consumeEmailChange, EMAIL, issueEmailChange, LoginError, normalizeEmail } from "./email-login";
import { publicUrl } from "./email/url";
import { LANDING_PATH } from "./seo";
import { typedMatches } from "./confirm-text";
import { allow } from "./ratelimit";
import {
  acceptInvite, applyEmailChange, deleteAccount, deleteWorkspace, invite, removeMember, requireOwner, revokeInvite, setRole, signOutEverywhere,
  WorkspaceError, type WorkspaceRole,
} from "./workspace";

/** /app: people in a workspace, invitations, account settings. Every action re-checks the session and role. */

export interface FormState { error?: string; info?: string }

const msg = async () => {
  const locale = await requestLocale();
  return { locale, t: await getTranslations({ locale, namespace: "account.server" }) };
};

async function me() {
  const account = await getAccount();
  if (!account) redirect("/app/login");
  return account;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const role = (v: unknown): WorkspaceRole => (v === "owner" ? "owner" : "member");

/** Short codes in the URL (never free text) for errors of buttons without a form state. */
const code = (e: WorkspaceError) => (e.code === "last_owner" ? "last_owner" : "not_owner");

/* ---------- Workspace settings ---------- */

/** Owners rename the workspace (the console, invitations and billing show the name; boards don't). */
export async function renameWorkspaceAction(workspaceId: string, _: FormState, form: FormData): Promise<FormState> {
  const account = await me();
  const { locale } = await msg();
  const t = await getTranslations({ locale, namespace: "console.settings" });
  if (!UUID.test(workspaceId)) return { error: new WorkspaceError("no_workspace").text(locale) };
  const name = String(form.get("name") ?? "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 60) return { error: t("nameLength") };
  try {
    await requireOwner(account, workspaceId);
  } catch (e) {
    if (e instanceof WorkspaceError) return { error: e.text(locale) };
    throw e;
  }
  const [old] = await db.select({ name: schema.workspaces.name }).from(schema.workspaces).where(eq(schema.workspaces.id, workspaceId));
  if (old?.name === name) return { info: t("saved") };
  await db.update(schema.workspaces).set({ name }).where(eq(schema.workspaces.id, workspaceId));
  await logActivity({ workspaceId, actor: who(account), action: "workspace.renamed", detail: `${old?.name ?? ""} → ${name}` });
  revalidatePath(`/app/w/${workspaceId}`, "layout");
  return { info: t("saved") };
}

/* ---------- People ---------- */

export async function inviteAction(workspaceId: string, _: FormState, form: FormData): Promise<FormState> {
  const account = await me();
  const { locale, t } = await msg();
  if (!UUID.test(workspaceId)) return { error: new WorkspaceError("no_workspace").text(locale) };
  const email = normalizeEmail(String(form.get("email") ?? ""));
  if (!EMAIL.test(email)) return { error: t("validEmail") };
  if (!allow("invite", account.id)) return { error: t("tooManyInvites") };
  try {
    const sent = await invite(account, workspaceId, email, role(form.get("role")), locale);
    revalidatePath(`/app/w/${workspaceId}/people`);
    return { info: sent ? t("inviteSent", { email }) : t("inviteNoSmtp") };
  } catch (e) {
    if (e instanceof WorkspaceError) return { error: e.text(locale) };
    throw e;
  }
}

export async function revokeInviteAction(workspaceId: string, inviteId: string) {
  const account = await me();
  if (!UUID.test(workspaceId) || !UUID.test(inviteId)) return;
  try { await revokeInvite(account, workspaceId, inviteId); } catch (e) {
    if (e instanceof WorkspaceError) redirect(`/app/w/${workspaceId}/people?e=${code(e)}`);
    throw e;
  }
  redirect(`/app/w/${workspaceId}/people`);
}

export async function removeMemberAction(workspaceId: string, accountId: string) {
  const account = await me();
  if (!UUID.test(workspaceId) || !UUID.test(accountId)) return;
  try { await removeMember(account, workspaceId, accountId); } catch (e) {
    if (e instanceof WorkspaceError) redirect(`/app/w/${workspaceId}/people?e=${code(e)}`);
    throw e;
  }
  // The person who left lands in another workspace, told so; the owner stays on People (the form shows a toast).
  if (accountId === account.id) redirect("/app?left=1");
  revalidatePath(`/app/w/${workspaceId}`, "layout");
}

export async function setRoleAction(workspaceId: string, accountId: string, form: FormData) {
  const account = await me();
  if (!UUID.test(workspaceId) || !UUID.test(accountId)) return;
  try { await setRole(account, workspaceId, accountId, role(form.get("role"))); } catch (e) {
    if (e instanceof WorkspaceError) redirect(`/app/w/${workspaceId}/people?e=${code(e)}`);
    throw e;
  }
  revalidatePath(`/app/w/${workspaceId}`, "layout");
}

export async function acceptInviteAction(token: string) {
  let account;
  try { account = await acceptInvite(token); } catch (e) {
    if (e instanceof WorkspaceError) redirect("/app/invite?expired=1");
    throw e;
  }
  (await cookies()).set(appCookie(account));
  (await cookies()).set(noStatsCookie);
  redirect("/app");
}

/* ---------- Account ---------- */

export async function renameAction(_: FormState, form: FormData): Promise<FormState> {
  const account = await me();
  const { t } = await msg();
  const raw = String(form.get("name") ?? "");
  // Said, not silently stripped: the name would otherwise be saved different from what was typed.
  if (/[<>]/.test(raw)) return { error: t("nameChars") };
  const name = raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if ((account.name ?? "") === name) return { info: t("nameSaved") };
  await db.update(schema.accounts).set({ name: name || null }).where(eq(schema.accounts.id, account.id));
  // The name shows in every workspace this account belongs to, so each one's activity records it.
  const detail = `${account.name || account.email} → ${name || account.email}`;
  const memberships = await db.select({ id: schema.workspaceMembers.workspaceId }).from(schema.workspaceMembers).where(eq(schema.workspaceMembers.accountId, account.id));
  for (const w of memberships) await logActivity({ workspaceId: w.id, actor: who(account), action: "account.renamed", detail });
  // And on the boards, where the team picks and reads each other by name.
  await syncBoardNames(db, { id: account.id, email: account.email, name: name || null });
  revalidatePath("/app", "layout");
  return { info: t("nameSaved") };
}

export async function requestEmailChangeAction(_: FormState, form: FormData): Promise<FormState> {
  const account = await me();
  const { locale, t } = await msg();
  const email = normalizeEmail(String(form.get("email") ?? ""));
  if (email === account.email) return { error: t("sameEmail") };
  const taken = await db.query.accounts.findFirst({ where: eq(schema.accounts.email, email), columns: { id: true } });
  if (taken) return { error: t("emailTaken", { email }) };
  try {
    const { sent } = await issueEmailChange(db, account.id, email, `${publicUrl()}/app/account/email`, locale);
    return { info: sent ? t("linkSent", { email }) : t("noSmtpLink") };
  } catch (e) {
    if (e instanceof LoginError) return { error: e.message };
    throw e;
  }
}

export async function confirmEmailChangeAction(token: string) {
  const account = await me();
  let change;
  try { change = await consumeEmailChange(db, token); } catch (e) {
    if (e instanceof LoginError) redirect("/app/account?e=expired");
    throw e;
  }
  // The link belongs to one account; opening it while signed in as someone else does nothing.
  if (change.accountId !== account.id) redirect("/app/account?e=other");
  try { await applyEmailChange(account.id, change.email, await requestLocale()); } catch (e) {
    if (e instanceof WorkspaceError) redirect("/app/account?e=taken");
    throw e;
  }
  // The header's account menu (layout) shows the address too; without this it keeps the old one.
  revalidatePath("/app", "layout");
  redirect("/app/account?changed=1");
}

/** Owner only, confirmed by typing the workspace's name. Then the console's first other workspace (or a new one). */
export async function deleteWorkspaceAction(workspaceId: string, _: FormState, form: FormData): Promise<FormState> {
  const account = await me();
  const { locale } = await msg();
  const t = await getTranslations({ locale, namespace: "console.settings" });
  if (!UUID.test(workspaceId)) return { error: new WorkspaceError("no_workspace").text(locale) };
  const [ws] = await db.select({ name: schema.workspaces.name }).from(schema.workspaces).where(eq(schema.workspaces.id, workspaceId));
  if (!ws) return { error: new WorkspaceError("no_workspace").text(locale) };
  if (!typedMatches(String(form.get("confirm") ?? ""), ws.name)) return { error: t("deleteTypeName") };
  try { await deleteWorkspace(account, workspaceId); } catch (e) {
    if (e instanceof WorkspaceError) return { error: e.text(locale) };
    throw e;
  }
  revalidatePath("/app", "layout");
  redirect("/app?workspaceDeleted=1");
}

export async function signOutEverywhereAction() {
  const account = await me();
  await signOutEverywhere(account.id);
  (await cookies()).set({ name: APP_COOKIE, value: "", path: "/app", maxAge: 0 });
  redirect("/app/login?signedOut=1");
}

export async function deleteAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const account = await me();
  const { locale, t } = await msg();
  if (process.env.OZVI_MODE !== "cloud") return { error: t("selfHostDelete") };
  if (normalizeEmail(String(form.get("confirm") ?? "")) !== account.email) return { error: t("typeEmail") };
  try { await deleteAccount(account); } catch (e) {
    if (e instanceof WorkspaceError) return { error: e.text(locale) };
    throw e;
  }
  (await cookies()).set({ name: APP_COOKIE, value: "", path: "/app", maxAge: 0 });
  // Straight to the landing in the console's language: "/" would render Slovak first and hop to /en.
  redirect(`${LANDING_PATH[locale]}?deleted=1`);
}
