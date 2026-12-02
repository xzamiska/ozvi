import { createDb, schema, withProject, withSystem } from "@ozvi/db";
import { presets } from "@ozvi/theme";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Row } from "@/components/ItemRow";

process.env.OZVI_SESSION_SECRET ??= "test-session-secret-0123456789abcdef";
process.env.OZVI_SECRET_KEY ??= "test-secret-key-0123456789abcdef-xyz";
process.env.DATABASE_URL ??= "postgres://ozvi:ozvi@localhost:5446/ozvi";

const { exportItems, listFilter } = await import("./export");
const { addMrrLabels } = await import("./row-extras");

const db = createDb(process.env.DATABASE_URL);
const up = await db.execute(sql`select 1`).then(() => true, () => false);
const slug = `bugmrr-${Date.now()}`;
let project: typeof schema.projects.$inferSelect;
let bug: typeof schema.items.$inferSelect;

describe.skipIf(!up)("bugs carry the customers' MRR, like ideas", () => {
  beforeAll(async () => {
    await withSystem(db, async (tx) => {
      const [w] = await tx.insert(schema.workspaces).values({ slug, name: "B" }).returning();
      project = (await tx.insert(schema.projects).values({ workspaceId: w!.id, slug, name: "B test", theme: presets.ozvi, itemSeq: 2 }).returning())[0]!;
      const [rep, other] = await tx.insert(schema.users).values([
        { projectId: project.id, externalId: "rep", name: "Rep", email: "rep@x.sk", traits: { company: "Acme", plan: "Pro", mrr: 12000, currency: "EUR" } },
        { projectId: project.id, externalId: "oth", name: "Oth", email: "oth@x.sk", traits: { company: "Beta", plan: "Start", mrr: 3000, currency: "EUR" } },
      ]).returning();
      bug = (await tx.insert(schema.items).values({ projectId: project.id, kind: "bug", number: 1, title: "Padá tlač", status: "new", authorId: rep!.id }).returning())[0]!;
      await tx.insert(schema.items).values({ projectId: project.id, kind: "bug", number: 2, title: "Tlač nejde", status: "wont_fix", authorId: other!.id, mergedIntoId: bug.id });
    });
  });
  afterAll(async () => {
    await withSystem(db, (tx) => tx.delete(schema.workspaces).where(eq(schema.workspaces.slug, slug)));
  });

  it("the bugs CSV has the affected companies and their MRR (reporter + merged reporters)", async () => {
    const sheet = await withProject(db, project.id, (tx) => exportItems(tx, listFilter("bug", new URLSearchParams({ s: "open" })), "en", ",", (n) => `https://x/i/${n}`));
    const col = (name: string) => sheet.header.indexOf(name);
    expect(col("Affected companies")).toBeGreaterThan(-1);
    expect(col("MRR affected")).toBeGreaterThan(-1);
    expect(sheet.header).not.toContain("Companies asking");
    expect(sheet.rows).toHaveLength(1);
    const row = sheet.rows[0]!;
    expect(row[col("Affected companies")]).toBe(2);
    expect(row[col("MRR affected")]).toBe("150.00 EUR");
    expect(row[col("Plan")]).toBe("Pro");
  });

  it("a bug row gets the same MRR label as an idea row", async () => {
    const rows = [{ id: bug.id, authorId: bug.authorId } as Row];
    await withProject(db, project.id, (tx) => addMrrLabels(tx, "en", rows));
    expect(rows[0]!.mrrLabel).toMatch(/150/);
  });
});
