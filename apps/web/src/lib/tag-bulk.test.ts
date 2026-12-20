import { createDb, schema, withProject, withSystem } from "@ozvi/db";
import { presets } from "@ozvi/theme";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Tag actions the team runs from a list, against the real DB with the request context mocked:
 * creating a tag from the picker, and adding/removing one tag on many items from the bulk bar.
 * Covers the role gate (team only) and project scoping (another project's tags and items don't exist).
 */

process.env.OZVI_SESSION_SECRET ??= "test-session-secret-0123456789abcdef";
process.env.OZVI_SECRET_KEY ??= "test-secret-key-0123456789abcdef-xyz";

type User = typeof schema.users.$inferSelect;
type Project = typeof schema.projects.$inferSelect;
const me = vi.hoisted(() => ({ project: undefined as unknown, user: null as unknown }));

vi.mock("./project", async (orig) => ({
  ...(await orig<typeof import("./project")>()),
  getCtx: async () => {
    const user = me.user as User | null;
    return { project: me.project, user, isTeam: user?.role === "team" || user?.role === "admin", plan: "self", locale: "sk", theme: undefined };
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {} }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw Object.assign(new Error("NEXT_REDIRECT"), { url }); }, notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (k: string, v?: Record<string, unknown>) => (v ? `${k} ${JSON.stringify(v)}` : k),
}));

const db = createDb(process.env.DATABASE_URL);
const up = await db.execute(sql`select 1 from tags limit 0`).then(() => true, () => false);
const run = Date.now().toString(36);

const { createTagFromPicker } = await import("./tag-actions");
const { bulkUpdate } = await import("./actions");
const { createItemFor } = await import("./items");
const tags = await import("./tags");

describe.skipIf(!up)("team tagging from the list", () => {
  let a: Project, b: Project;
  let team: User, member: User, otherTeam: User;
  let items: string[] = [];
  let otherItem: string;

  const as = (project: Project, user: User | null) => { me.project = project; me.user = user; };
  const tagNames = async (project: Project, itemId: string) =>
    ((await withProject(db, project.id, (tx) => tags.tagsByItem(tx, [itemId], true))).get(itemId) ?? []).map((t) => t.name);
  const form = (sel: string[], fields: Record<string, string>) => {
    const f = new FormData();
    for (const s of sel) f.append("sel", s);
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };

  beforeAll(async () => {
    await withSystem(db, async (tx) => {
      const [w] = await tx.insert(schema.workspaces).values({ slug: `tagbulk-${run}`, name: "Tag bulk" }).returning();
      [a, b] = (await tx.insert(schema.projects).values([
        { workspaceId: w!.id, slug: `tagbulk-a-${run}`, name: "A", theme: presets.ozvi },
        { workspaceId: w!.id, slug: `tagbulk-b-${run}`, name: "B", theme: presets.ozvi },
      ]).returning()) as [Project, Project];
      [team, member] = (await tx.insert(schema.users).values([
        { projectId: a.id, externalId: "t", name: "Tím", email: "t@x.sk", role: "team" },
        { projectId: a.id, externalId: "m", name: "Člen", email: "m@x.sk" },
      ]).returning()) as [User, User];
      [otherTeam] = (await tx.insert(schema.users).values([{ projectId: b.id, externalId: "t", name: "Tím B", email: "tb@x.sk", role: "team" }]).returning()) as [User];
    });
    const numbers = [
      await createItemFor(a, member, { kind: "bug", title: "Faktúra sa neuloží", body: "", context: null, files: [] }),
      await createItemFor(a, member, { kind: "bug", title: "Export padá", body: "", context: null, files: [] }),
      await createItemFor(a, member, { kind: "idea", title: "Tmavý režim", body: "", context: null, files: [] }),
    ];
    items = await withProject(db, a.id, async (tx) => Promise.all(numbers.map(async (n) => (await tx.query.items.findFirst({ where: eq(schema.items.number, n) }))!.id)));
    const nb = await createItemFor(b, otherTeam, { kind: "bug", title: "Iný projekt", body: "", context: null, files: [] });
    otherItem = (await withProject(db, b.id, (tx) => tx.query.items.findFirst({ where: eq(schema.items.number, nb) })))!.id;
  });
  afterAll(async () => {
    await withSystem(db, (tx) => tx.delete(schema.workspaces).where(eq(schema.workspaces.slug, `tagbulk-${run}`)));
  });

  it("the team creates a tag from the picker: team-only, put on the item; duplicates and members refused", async () => {
    as(a, team);
    const r = await createTagFromPicker(a.slug, items[0]!, "  Platby  ");
    expect(r.error).toBeUndefined();
    expect(r.tag).toMatchObject({ name: "Platby", public: false, color: "neutral" });
    expect(r.tags?.map((t) => t.name)).toEqual(["Platby"]);
    expect(await tagNames(a, items[0]!)).toEqual(["Platby"]);
    // Same name in another case: already exists, nothing created.
    expect((await createTagFromPicker(a.slug, items[1]!, "platby")).error).toMatch(/už existuje/);
    expect(await tagNames(a, items[1]!)).toEqual([]);
    // A customer can't create tags.
    as(a, member);
    expect((await createTagFromPicker(a.slug, items[1]!, "Spam")).error).toBe("teamOnly");
    as(a, null);
    expect((await createTagFromPicker(a.slug, items[1]!, "Spam")).error).toBe("teamOnly");
    const names = (await withProject(db, a.id, (tx) => tags.listTags(tx, true))).map((t) => t.name);
    expect(names).not.toContain("Spam");
  });

  it("creating from the picker can't reach another project's item, and a full item keeps no half-made tag", async () => {
    as(a, team);
    expect((await createTagFromPicker(a.slug, otherItem, "Cudzí")).error).toBe("itemMissing");
    expect((await withProject(db, a.id, (tx) => tags.listTags(tx, true))).map((t) => t.name)).not.toContain("Cudzí");
    // Fill item 3 up to the limit, then try to create one more: refused and rolled back.
    const filler = await withProject(db, a.id, async (tx) => {
      const out = [];
      for (let i = 0; i < 8; i++) out.push(await tags.createTag(tx, a, { name: `Plný ${i}`, color: "neutral", public: true }));
      return out;
    });
    await withProject(db, a.id, async (tx) => tags.setItemTags(tx, a, team, (await tx.query.items.findFirst({ where: eq(schema.items.id, items[2]!) }))!, filler.map((t) => t.id)));
    expect((await createTagFromPicker(a.slug, items[2]!, "Deviaty")).error).toBeTruthy();
    expect((await withProject(db, a.id, (tx) => tags.listTags(tx, true))).map((t) => t.name)).not.toContain("Deviaty");
  });

  it("bulk: the team adds one tag to all selected items and removes it again; full items are skipped and counted", async () => {
    as(a, team);
    const [tag] = await withProject(db, a.id, async (tx) => [await tags.createTag(tx, a, { name: "Triáž", color: "amber", public: true })]);
    const add = await bulkUpdate(a.slug, form(items, { tag: `add:${tag!.id}` }));
    expect(add.error).toBeUndefined();
    // Item 3 already carries the most tags allowed: skipped, not an error for the others.
    expect(add.tagged).toEqual({ name: "Triáž", on: true, n: 2, full: 1 });
    expect(add.changed).toBe(2);
    expect(await tagNames(a, items[0]!)).toEqual(["Triáž", "Platby"]);
    expect(await tagNames(a, items[1]!)).toEqual(["Triáž"]);
    expect(await tagNames(a, items[2]!)).not.toContain("Triáž");
    // Again: nothing to add.
    expect((await bulkUpdate(a.slug, form(items, { tag: `add:${tag!.id}` }))).tagged).toMatchObject({ n: 0, full: 1 });

    const rm = await bulkUpdate(a.slug, form(items.slice(0, 2), { tag: `remove:${tag!.id}` }));
    expect(rm.tagged).toEqual({ name: "Triáž", on: false, n: 2, full: 0 });
    expect(await tagNames(a, items[0]!)).toEqual(["Platby"]);
    expect(await tagNames(a, items[1]!)).toEqual([]);

    // Tag and status together: one batch, one Activity row naming both.
    const both = await bulkUpdate(a.slug, form([items[0]!], { tag: `add:${tag!.id}`, status: "confirmed" }));
    expect(both.changed).toBe(1);
    const log = await withSystem(db, (tx) => tx.select().from(schema.activity).where(eq(schema.activity.projectId, a.id)));
    expect(log.map((l) => l.detail).join("\n")).toMatch(/→ Potvrdené · \+Štítok: Triáž/);
  });

  it("bulk tagging is team-only and stays inside the project", async () => {
    const [tagA] = await withProject(db, a.id, async (tx) => [await tags.createTag(tx, a, { name: "Len A", color: "neutral", public: true })]);
    const [tagB] = await withProject(db, b.id, async (tx) => [await tags.createTag(tx, b, { name: "Len B", color: "neutral", public: true })]);
    // A customer gets the team-only error, nothing changes.
    as(a, member);
    expect((await bulkUpdate(a.slug, form([items[1]!], { tag: `add:${tagA!.id}` }))).error).toBeTruthy();
    expect(await tagNames(a, items[1]!)).toEqual([]);
    // Another project's tag doesn't exist here: the batch fails before anything moves.
    as(a, team);
    const foreignTag = await bulkUpdate(a.slug, form([items[1]!], { tag: `add:${tagB!.id}`, status: "confirmed" }));
    expect(foreignTag.error).toBeTruthy();
    expect(await tagNames(a, items[1]!)).toEqual([]);
    expect((await withProject(db, a.id, (tx) => tx.query.items.findFirst({ where: eq(schema.items.id, items[1]!) })))!.status).toBe("new");
    // Another project's item in the selection is invisible (RLS): skipped, untouched.
    const foreignItem = await bulkUpdate(a.slug, form([otherItem, items[1]!], { tag: `add:${tagA!.id}` }));
    expect(foreignItem.tagged).toMatchObject({ n: 1 });
    expect(await tagNames(b, otherItem)).toEqual([]);
    // The other project's team can't use project A's tag on its own items either.
    as(b, otherTeam);
    expect((await bulkUpdate(b.slug, form([otherItem], { tag: `add:${tagA!.id}` }))).error).toBeTruthy();
    expect(await tagNames(b, otherItem)).toEqual([]);
    // A forged value is no change at all.
    expect(await bulkUpdate(b.slug, form([otherItem], { tag: "add:nope" }))).toEqual({ changed: 0 });
  });
});
