import { createDb, encryptSecret, schema, withProject, withSystem } from "@ozvi/db";
import { signOzviToken } from "@ozvi/sdk";
import { presets } from "@ozvi/theme";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.OZVI_SESSION_SECRET ??= "test-session-secret-0123456789abcdef";
process.env.OZVI_SECRET_KEY ??= "test-secret-key-0123456789abcdef-xyz";
process.env.DATABASE_URL ??= "postgres://ozvi:ozvi@localhost:5446/ozvi";

/** "My data" → "Uložiť meno" against the real DB, and how SSO names take precedence (lib/display-name.ts). */

const ctx = vi.hoisted(() => ({ userId: "", project: undefined as unknown }));
vi.mock("./project", async (orig) => ({
  ...(await orig<typeof import("./project")>()),
  getCtx: async () => {
    const { db } = await import("./db");
    const { schema: s, withProject: wp } = await import("@ozvi/db");
    const { eq: e } = await import("drizzle-orm");
    const p = ctx.project as typeof schema.projects.$inferSelect;
    const user = ctx.userId ? (await wp(db, p.id, (tx) => tx.query.users.findFirst({ where: e(s.users.id, ctx.userId) }))) ?? null : null;
    return { project: p, user, locale: "sk" };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: () => {} }), headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw Object.assign(new Error("NEXT_REDIRECT"), { url }); } }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));

const { saveBoardName } = await import("./privacy-actions");
const { userFromToken } = await import("./sso");

const db = createDb();
const secret = "names-secret-0123456789abcdef-0123456789abcd";
const slug = `nm-${Date.now().toString(36)}`;
let project: typeof schema.projects.$inferSelect;

const form = (name: string) => { const f = new FormData(); f.set("name", name); return f; };
const stored = async (id: string) => (await withProject(db, project.id, (tx) => tx.query.users.findFirst({ where: eq(schema.users.id, id) })))!;
async function member(externalId: string, extra: Partial<typeof schema.users.$inferInsert> = {}) {
  return (await withProject(db, project.id, (tx) => tx.insert(schema.users).values({ projectId: project.id, externalId, email: `${externalId}@firma.test`, ...extra }).returning()))[0]!.id;
}
const save = async (id: string, name: string) => { ctx.userId = id; return saveBoardName(slug, {}, form(name)); };

beforeAll(async () => {
  await withSystem(db, async (tx) => {
    const [w] = await tx.insert(schema.workspaces).values({ slug, name: slug }).returning();
    project = (await tx.insert(schema.projects).values({ workspaceId: w!.id, slug, name: "Appka", theme: presets.ozvi, ssoSecretEnc: encryptSecret(secret) }).returning())[0]!;
  });
  ctx.project = project;
});
afterAll(async () => {
  await withSystem(db, (tx) => tx.delete(schema.workspaces).where(eq(schema.workspaces.slug, slug)));
});

describe("saving a board name", () => {
  it("saves a tidied name, and an empty field clears it", async () => {
    const id = await member("email:jana");
    expect(await save(id, "  Jana ‮ Nováková ")).toEqual({ ok: "nameSaved" });
    expect((await stored(id)).name).toBe("Jana Nováková");
    expect(await save(id, "   ")).toEqual({ ok: "nameCleared" });
    expect((await stored(id)).name).toBeNull();
  });

  it("refuses markup, an over-long name and an e-mail address, keeping the old name", async () => {
    const id = await member("email:karol", { name: "Karol" });
    expect(await save(id, "<img src=x onerror=alert(1)>")).toEqual({ error: "nameError.chars" });
    expect(await save(id, "k".repeat(61))).toEqual({ error: "nameError.long" });
    expect(await save(id, "karol@firma.test")).toEqual({ error: "nameError.email" });
    expect((await stored(id)).name).toBe("Karol");
  });

  it("only changes the signed-in person; signed out it says to sign in", async () => {
    const a = await member("email:a", { name: "A" });
    const b = await member("email:b", { name: "B" });
    await save(a, "Anna");
    expect((await stored(b)).name).toBe("B");
    ctx.userId = "";
    expect(await saveBoardName(slug, {}, form("X"))).toEqual({ error: "signInAgain" });
  });

  it("a blocked person cannot rename themself", async () => {
    const id = await member("email:blocked", { name: "Old", blockedAt: new Date() });
    expect(await save(id, "New")).toEqual({ error: "nameError.blocked" });
    expect((await stored(id)).name).toBe("Old");
  });
});

describe("SSO precedence", () => {
  const signIn = (claims: Record<string, unknown>) => userFromToken(project, signOzviToken({ id: "app-77", email: "eva@firma.test", ...claims }, secret));

  it("without a name from the app, the person's own name survives sign-ins", async () => {
    const u = await signIn({});
    expect(u.name).toBeNull();
    expect(u.nameFromApp).toBe(false);
    expect(await save(u.id, "Eva z boardu")).toEqual({ ok: "nameSaved" });
    const again = await signIn({});
    expect(again.name).toBe("Eva z boardu");
  });

  it("a name from the app wins and locks the field", async () => {
    const u = await signIn({ name: "  Eva​ Malá " });
    expect(u.name).toBe("Eva Malá");
    expect(u.nameFromApp).toBe(true);
    expect(await save(u.id, "Iné meno")).toEqual({ error: "nameError.fromApp" });
    expect((await stored(u.id)).name).toBe("Eva Malá");
  });

  it("when the app stops sending a name, its old one is dropped and the person may set their own", async () => {
    const u = await signIn({});
    expect(u.name).toBeNull();
    expect(u.nameFromApp).toBe(false);
    expect(await save(u.id, "Eva")).toEqual({ ok: "nameSaved" });
  });

  it("an e-mail address sent as the name is no name (it would be public)", async () => {
    const u = await signIn({ name: "eva@firma.test" });
    expect(u.name).toBe("Eva");
    expect(u.nameFromApp).toBe(false);
  });
});
