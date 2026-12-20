import { createDb, schema, withProject, withSystem } from "@ozvi/db";
import { presets } from "@ozvi/theme";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.OZVI_SESSION_SECRET ??= "test-session-secret-0123456789abcdef";
process.env.OZVI_SECRET_KEY ??= "test-secret-key-0123456789abcdef-xyz";
process.env.DATABASE_URL ??= "postgres://ozvi:ozvi@localhost:5446/ozvi";

const { statusAudience, audienceSize } = await import("./email/notify");

const db = createDb(process.env.DATABASE_URL);
const up = await db.execute(sql`select 1`).then(() => true, () => false);
const slug = `audience-${Date.now()}`;
type User = typeof schema.users.$inferSelect;
type Item = typeof schema.items.$inferSelect;
let project: typeof schema.projects.$inferSelect;
let u: Record<"team" | "author" | "talker" | "talker2" | "quiet" | "voter" | "dup", User>;
let idea: Item;
let bug: Item;

describe.skipIf(!up)("status e-mail preview: who it reaches, by role", () => {
  beforeAll(async () => {
    await withSystem(db, async (tx) => {
      const [w] = await tx.insert(schema.workspaces).values({ slug, name: "A" }).returning();
      project = (await tx.insert(schema.projects).values({ workspaceId: w!.id, slug, name: "A test", theme: presets.ozvi, itemSeq: 4 }).returning())[0]!;
      const rows = await tx.insert(schema.users).values(
        (["team", "author", "talker", "talker2", "quiet", "voter", "dup"] as const).map((n) => ({
          projectId: project.id, externalId: n, name: n, email: `${n}@x.sk`, role: n === "team" ? "team" as const : "member" as const,
          emailOptOut: n === "quiet",
        })),
      ).returning();
      u = Object.fromEntries(rows.map((r) => [r.externalId, r])) as typeof u;
      [idea, bug] = (await tx.insert(schema.items).values([
        { projectId: project.id, kind: "idea", number: 1, title: "Nápad", status: "open", authorId: u.author.id },
        { projectId: project.id, kind: "bug", number: 2, title: "Chyba", status: "new", authorId: u.author.id },
      ]).returning()) as [Item, Item];
      await tx.insert(schema.items).values([
        { projectId: project.id, kind: "idea", number: 3, title: "Duplicita", status: "declined", authorId: u.dup.id, mergedIntoId: idea.id },
        { projectId: project.id, kind: "bug", number: 4, title: "Tá istá chyba", status: "wont_fix", authorId: u.dup.id, mergedIntoId: bug.id },
      ]);
      await tx.insert(schema.votes).values({ projectId: project.id, itemId: idea.id, userId: u.voter.id });
      await tx.insert(schema.comments).values([
        { projectId: project.id, itemId: idea.id, authorId: u.talker.id, body: "a" },
        { projectId: project.id, itemId: idea.id, authorId: u.talker.id, body: "b" },
        { projectId: project.id, itemId: idea.id, authorId: u.talker2.id, body: "c" },
        { projectId: project.id, itemId: idea.id, authorId: u.quiet.id, body: "opted out" },
        { projectId: project.id, itemId: idea.id, authorId: u.team.id, body: "team" },
        { projectId: project.id, itemId: idea.id, authorId: u.voter.id, body: "internal", internal: true },
        { projectId: project.id, itemId: bug.id, authorId: u.team.id, body: "team on the bug" },
      ]);
    });
  });
  afterAll(async () => {
    await withSystem(db, (tx) => tx.delete(schema.workspaces).where(eq(schema.workspaces.slug, slug)));
  });

  it("an idea: the author, each public commenter once, the merged duplicate's author; not the mover, voters or opted-out people", async () => {
    const a = await withProject(db, project.id, (tx) => statusAudience(tx, idea, u.team.id, "planned"));
    expect(a).toEqual({ author: 1, commenters: 2, duplicates: 1 });
    expect(audienceSize(a)).toBe(4);
  });

  it("the author moving their own idea is not counted", async () => {
    const a = await withProject(db, project.id, (tx) => statusAudience(tx, idea, u.author.id, "planned"));
    expect(a.author).toBe(0);
  });

  it("no move, no mail", async () => {
    const a = await withProject(db, project.id, (tx) => statusAudience(tx, idea, u.team.id, "open"));
    expect(audienceSize(a)).toBe(0);
  });

  it("a bug: the reporter and other followers; merged reporters only when it becomes fixed", async () => {
    const other = await withProject(db, project.id, (tx) => statusAudience(tx, bug, u.author.id, "in_progress"));
    expect(other).toEqual({ author: 0, commenters: 1, duplicates: 0 });
    const fixed = await withProject(db, project.id, (tx) => statusAudience(tx, bug, u.team.id, "fixed"));
    expect(fixed).toEqual({ author: 1, commenters: 0, duplicates: 1 });
  });
});
