"use server";

import { schema, withProject } from "@ozvi/db";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logActivity, who } from "./activity";
import { db } from "./db";
import { getCtx } from "./project";
import { typedMatches } from "./confirm-text";
import { isPace } from "./email/pace";
import { deleteProject, eraseMe } from "./privacy";
import { cookieName } from "./session";
import { getTranslations } from "next-intl/server";
import { boardUserIsOwner } from "./workspace";
import { checkBoardName, NAME_MAX } from "./display-name";

export interface PrivacyState { error?: string }

export async function eraseMyData(slug: string, _: PrivacyState, form: FormData): Promise<PrivacyState> {
  const { project, user, locale } = await getCtx(slug);
  const t = await getTranslations({ locale, namespace: "errors" });
  if (!user) return { error: t("signInAgain") };
  if (form.get("confirm") !== "on") return { error: t("eraseConfirm") };
  if (user.role === "admin") return { error: t("eraseAdmin") };
  await eraseMe(project, user);
  (await cookies()).set({ name: cookieName(slug), value: "", path: `/${slug}`, maxAge: 0 });
  redirect(`/${slug}/ideas?erased=1`);
}

export async function deleteWholeProject(slug: string, _: PrivacyState, form: FormData): Promise<PrivacyState> {
  const { project, user, locale } = await getCtx(slug);
  const t = await getTranslations({ locale, namespace: "errors" });
  if (user?.role !== "admin") return { error: t("deleteAdminOnly") };
  // Deleting a whole project (and its audit trail) is the workspace owner's call, not any board admin's.
  if (!(await boardUserIsOwner(project, user))) return { error: t("deleteOwnerOnly") };
  if (!typedMatches(String(form.get("confirm") ?? ""), project.name)) return { error: t("deleteConfirm", { name: project.name }) };
  await deleteProject(project);
  // Without projectId: the project's own rows (and their activity) are gone, this one stays with the workspace.
  await logActivity({ workspaceId: project.workspaceId, actor: who(user), action: "project.deleted", detail: `${project.name} (/${project.slug})` });
  redirect(process.env.OZVI_MODE === "cloud" ? "/app" : "/");
}

/** "My data" → e-mails: the same switch as the unsubscribe link in every e-mail. */
export async function setEmails(slug: string, on: boolean) {
  const { project, user } = await getCtx(slug);
  if (!user) redirect(`/${slug}`);
  await withProject(db, project.id, (tx) => tx.update(schema.users).set({ emailOptOut: !on }).where(eq(schema.users.id, user.id)));
  revalidatePath(`/${slug}/me`);
}

const TEAM_MAIL = ["newBug", "newIdea", "comments", "assigned", "digest"] as const;

/** "My data" → Team e-mails (team and admins): which team e-mails this person wants. */
export async function setTeamMail(slug: string, form: FormData) {
  const { project, user } = await getCtx(slug);
  if (!user) redirect(`/${slug}`);
  if (user.role !== "team" && user.role !== "admin") return;
  const pace = form.get("pace");
  const prefs = { ...Object.fromEntries(TEAM_MAIL.map((k) => [k, form.get(k) === "on"])), ...(isPace(pace) && pace !== "instant" && { pace }) };
  await withProject(db, project.id, async (tx) => {
    await tx.update(schema.users).set({ teamMail: prefs }).where(eq(schema.users.id, user.id));
    // Back to "right away": what already waits for a summary goes out in one now, not at the old time.
    if (!prefs.pace) await tx.update(schema.emails).set({ sendAfter: new Date() })
      .where(and(eq(schema.emails.userId, user.id), eq(schema.emails.status, "deferred")));
  });
  revalidatePath(`/${slug}/me`);
}

export interface NameState { error?: string; ok?: string }

/**
 * "My data" → "Uložiť meno": the name others see at this person's ideas and comments. The text is untrusted
 * (checkBoardName). A name the host app (or the Ozvi console) sends wins and is not editable here: it would be
 * overwritten at the next sign-in (rules in lib/display-name.ts). Blocked people keep their current name.
 */
export async function saveBoardName(slug: string, _: NameState, form: FormData): Promise<NameState> {
  const { project, user, locale } = await getCtx(slug);
  const t = await getTranslations({ locale, namespace: "board.me" });
  if (!user) return { error: (await getTranslations({ locale, namespace: "errors" }))("signInAgain") };
  if (user.nameFromApp) return { error: t("nameError.fromApp", { app: project.name }) };
  if (user.blockedAt) return { error: t("nameError.blocked") };
  const checked = checkBoardName(form.get("name"));
  if (!checked.ok) return { error: t(`nameError.${checked.error}`, { max: NAME_MAX }) };
  const [saved] = await withProject(db, project.id, (tx) => tx.update(schema.users).set({ name: checked.name })
    .where(and(eq(schema.users.id, user.id), eq(schema.users.nameFromApp, false))).returning({ id: schema.users.id }));
  // Raced with a sign-in that brought the app's name.
  if (!saved) return { error: t("nameError.fromApp", { app: project.name }) };
  revalidatePath(`/${slug}`, "layout");
  return { ok: t(checked.name ? "nameSaved" : "nameCleared") };
}
