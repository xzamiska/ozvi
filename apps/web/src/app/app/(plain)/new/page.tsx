import { PLAN_LIMITS, type PlanName } from "@ozvi/db";
import { presets } from "@ozvi/theme";
import { redirect } from "next/navigation";
import { NewProjectForm } from "@/components/NewProjectForm";
import { Page, PageHead } from "@/components/ozvi/page";
import { getTranslations } from "next-intl/server";
import { getAccount, workspacesOf } from "@/lib/account";
import { wantedPlan } from "@/lib/account-rules";

/** /app/new?w=<id> adds a project to that workspace; /app/new?workspace=new founds a new workspace with it. */
export default async function NewProject({ searchParams }: { searchParams: Promise<{ w?: string; workspace?: string; plan?: string; left?: string; noAccess?: string }> }) {
  const { w, workspace, plan, left, noAccess } = await searchParams;
  const account = await getAccount();
  if (!account) redirect("/app/login");
  const workspaces = await workspacesOf(account.id);
  const newWorkspace = workspace === "new" && workspaces.length > 0;
  const a = await getTranslations("account");
  const t = await getTranslations("account.newProject");
  // Full workspaces say so before the form is filled in, with the way to a higher plan (the action checks again).
  const s = await getTranslations("account.server");
  const c = await getTranslations("console");
  const full = Object.fromEntries(workspaces.flatMap((x) => {
    const plan = (x.plan ?? "self") as PlanName;
    const limit = PLAN_LIMITS[plan].projects;
    return x.projects.length >= limit
      ? [[x.id, { text: s("planLimit", { plan: c(`planName.${plan}`), projects: c("plan.fProjects", { count: limit }) }), href: `/app/w/${x.id}/plan`, label: s("toPlan") }]]
      : [];
  }));
  // Preset names are words (Grafit = graphite, Les = forest), so they are translated like the theme editor does.
  const pn = await getTranslations("admin.theme");
  const swatches = Object.entries(presets).map(([id, p]) => ({ id, name: pn.has(`presetNames.${id}`) ? pn(`presetNames.${id}` as never) : p.name, accent: p.colors.accent, canvas: p.colors.canvas, ink: p.colors.ink }));
  return (
    <Page measure="max-w-[760px]">
      <PageHead
        title={newWorkspace ? t("newWorkspaceTitle") : workspaces.length ? t("title") : t("welcome")}
        back={workspaces.length ? { href: w ? `/app/w/${w}` : "/app", label: a("layout.backToConsole") } : undefined}
        lede={newWorkspace ? t("newWorkspaceLede") : t("lede")}
      />
      {/* Left or removed from their only workspace: say so before the "welcome". */}
      {(left || noAccess) && (
        <p role="status" className="mb-6 rounded-xl border bg-surface px-5 py-3 text-[14px] font-medium">{(await getTranslations("console.settings"))(left ? "left" : "noAccess")}</p>
      )}
      <NewProjectForm full={newWorkspace ? {} : full} plan={wantedPlan(plan)} initial={w} newWorkspace={newWorkspace} workspaces={workspaces.map((w) => ({ id: w.id, name: w.name, projects: w.projects.map((p) => ({ name: p.name, slug: p.slug })) }))} swatches={swatches} base={(process.env.PUBLIC_URL ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "")} />
    </Page>
  );
}
