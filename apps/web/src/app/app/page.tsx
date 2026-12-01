import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LAST_WORKSPACE_COOKIE, pickWorkspace } from "@/lib/last-workspace";
import { getAccount, workspacesOf } from "@/lib/account";
import { wantedPlan } from "@/lib/account-rules";

export const dynamic = "force-dynamic";

/** The console always works inside one workspace: the one open last time (the switcher lists the rest). */
export default async function ConsoleHome({ searchParams }: { searchParams: Promise<{ created?: string; workspaceDeleted?: string; plan?: string; left?: string; noAccess?: string }> }) {
  const { created, workspaceDeleted, plan: p, left, noAccess } = await searchParams;
  const plan = wantedPlan(p);
  const account = await getAccount();
  if (!account) redirect("/app/login");
  const all = await workspacesOf(account.id);
  if (all.length === 0) redirect(plan ? `/app/new?plan=${plan}` : left ? "/app/new?left=1" : noAccess ? "/app/new?noAccess=1" : "/app/new");
  // After deleting a workspace: the next one, saying so.
  if (workspaceDeleted) redirect(`/app/w/${all[0]!.id}?workspaceDeleted=1`);
  // After leaving a workspace, or opening one this account is no longer in: the next one, saying why.
  if (left || noAccess) redirect(`/app/w/${all[0]!.id}?${left ? "left" : "noAccess"}=1`);
  const target = pickWorkspace(all, { created, last: (await cookies()).get(LAST_WORKSPACE_COOKIE)?.value })!;
  // A plan picked on the pricing table: its checkout, now that there is a workspace to pay for.
  if (plan) redirect(`/app/w/${target.id}/plan?want=${plan}`);
  redirect(`/app/w/${target.id}${created ? `?created=${encodeURIComponent(created)}` : ""}`);
}
