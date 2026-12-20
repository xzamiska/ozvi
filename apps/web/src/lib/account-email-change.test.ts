import { createDb, schema } from "@ozvi/db";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

process.env.OZVI_SESSION_SECRET ??= "test-session-secret-0123456789abcdef";

/** Confirming a new account address refreshes the console layout, so the header's menu shows the new address. */

const me = vi.hoisted(() => ({ account: undefined as unknown, revalidated: [] as string[][] }));

vi.mock("./account", async (orig) => ({ ...(await orig<typeof import("./account")>()), getAccount: async () => me.account }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw Object.assign(new Error("NEXT_REDIRECT"), { url }); } }));
vi.mock("next/cache", () => ({ revalidatePath: (...a: string[]) => { me.revalidated.push(a); } }));
vi.mock("@/i18n/server", () => ({ requestLocale: async () => "sk" }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));

const { confirmEmailChangeAction } = await import("./account-actions");
const { issueEmailChange } = await import("./email-login");

const db = createDb(process.env.DATABASE_URL);
const up = await db.execute(sql`select 1`).then(() => true, () => false);
const run = Date.now().toString(36);

describe.skipIf(!up)("confirmEmailChangeAction", () => {
  it("stores the new address and revalidates the /app layout", async () => {
    const [a] = await db.insert(schema.accounts).values({ email: `old-${run}@example.com` }).returning();
    me.account = a;
    const next = `new-${run}@example.com`;
    const { url } = await issueEmailChange(db, a!.id, next, "http://localhost/app/account/email", "sk");
    const token = new URL(url).searchParams.get("t")!;
    const err = await confirmEmailChangeAction(token).then(() => null, (e: { url?: string }) => e);
    expect(err?.url).toBe("/app/account?changed=1");
    expect((await db.query.accounts.findFirst({ where: eq(schema.accounts.id, a!.id) }))?.email).toBe(next);
    expect(me.revalidated).toContainEqual(["/app", "layout"]);
  });
});
