import { createDb, schema, withSystem } from "@ozvi/db";
import { presets } from "@ozvi/theme";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

process.env.OZVI_SESSION_SECRET ??= "test-session-secret-0123456789abcdef";
process.env.OZVI_SECRET_KEY ??= "test-secret-key-0123456789abcdef-xyz";
process.env.DATABASE_URL ??= "postgres://ozvi:ozvi@localhost:5446/ozvi";

const { applyCreemEvent } = await import("./creem");
const { billingNotice } = await import("./billing-mail");
const { accountTick } = await import("./email/worker");
type Cfg = Parameters<typeof applyCreemEvent>[0];
type Ev = Parameters<typeof applyCreemEvent>[1];

/** Owners hear about a failed payment, a cancellation (with the end date) and the fall back to Free, once per event. */
const db = createDb();
const up = await db.execute(sql`select 1`).then(() => true, () => false);
const tag = `bmail-${Date.now().toString(36)}`;
const cfg: Cfg = { apiKey: "k", webhookSecret: "w", base: "", products: { pro_year: "p_pro_y", pro_quarter: undefined, studio_year: undefined, studio_quarter: undefined } };
const owners = [`${tag}-a@example.test`, `${tag}-b@example.test`];
const member = `${tag}-m@example.test`;
let wsId = "";
let n = 0;

const sub = (status: string) => ({ id: `sub_${tag}`, status, product: { id: "p_pro_y" }, customer: { id: "c" }, current_period_end_date: "2027-11-19T12:00:00Z", metadata: { workspace_id: wsId } });
const ev = (eventType: string, status: string, id = `${tag}-e${++n}`): Ev => ({ id, eventType, created_at: Date.now() + ++n * 1000, object: sub(status) });
const mails = () => db.select().from(schema.accountEmails).where(eq(schema.accountEmails.workspaceId, wsId)).orderBy(schema.accountEmails.to);
const paying = () => db.update(schema.workspaces).set({ plan: "pro", planStatus: "active", planSource: "creem", creemSubscriptionId: `sub_${tag}`, creemEventAt: null }).where(eq(schema.workspaces.id, wsId));

describe("billingNotice: only transitions send", () => {
  it("maps plan/status changes to notices", () => {
    expect(billingNotice({ plan: "pro", planStatus: "active" }, { plan: "pro", status: "past_due" })).toBe("payment_failed");
    expect(billingNotice({ plan: "pro", planStatus: "past_due" }, { plan: "pro", status: "past_due" })).toBeNull();
    expect(billingNotice({ plan: "studio", planStatus: "active" }, { plan: "studio", status: "scheduled_cancel" })).toBe("cancelled");
    expect(billingNotice({ plan: "pro", planStatus: "scheduled_cancel" }, { plan: "pro", status: "scheduled_cancel" })).toBeNull();
    expect(billingNotice({ plan: "pro", planStatus: "scheduled_cancel" }, { plan: "free", status: "expired" })).toBe("ended");
    expect(billingNotice({ plan: "pro", planStatus: "past_due" }, { plan: "free", status: "canceled" })).toBe("ended");
    expect(billingNotice({ plan: "free", planStatus: "expired" }, { plan: "free", status: "expired" })).toBeNull();
    expect(billingNotice({ plan: "free", planStatus: null }, { plan: "pro", status: "active" })).toBeNull();
    expect(billingNotice({ plan: "pro", planStatus: "past_due" }, { plan: "pro", status: "active" })).toBeNull();
  });
});

describe.skipIf(!up)("billing e-mails to workspace owners (Creem webhook)", () => {
  beforeEach(async () => {
    if (!wsId) {
      await withSystem(db, async (tx) => {
        const [w] = await tx.insert(schema.workspaces).values({ slug: tag, name: "Platby s.r.o.", plan: "free" }).returning();
        wsId = w!.id;
        await tx.insert(schema.projects).values({ workspaceId: wsId, slug: tag, name: "Board", theme: presets.ozvi });
        const accs = await tx.insert(schema.accounts).values([...owners, member].map((email) => ({ email }))).returning();
        await tx.insert(schema.workspaceMembers).values(accs.map((a) => ({ workspaceId: wsId, accountId: a.id, role: a.email === member ? "member" : "owner" })));
      });
    }
    await db.delete(schema.accountEmails).where(eq(schema.accountEmails.workspaceId, wsId));
    await paying();
  });
  afterAll(async () => {
    if (!wsId) return;
    await withSystem(db, async (tx) => {
      await tx.delete(schema.workspaces).where(eq(schema.workspaces.id, wsId));
      await tx.delete(schema.accounts).where(inArray(schema.accounts.email, [...owners, member]));
    });
  });

  it("a failed payment e-mails every owner (not members), once, even when the webhook comes again", async () => {
    const e = ev("subscription.past_due", "past_due");
    await applyCreemEvent(cfg, e);
    let rows = await mails();
    expect(rows.map((r) => r.to)).toEqual(owners);
    expect(rows.every((r) => r.kind === "billing_payment_failed" && r.status === "queued")).toBe(true);
    expect(rows[0]!.subject).toBe("Platby s.r.o.: platba za plán Pro neprešla");
    expect(rows[0]!.text).toContain("Free");
    expect(rows[0]!.html).toContain(`/app/w/${wsId}/plan`);

    // The same event delivered again, and a later event in the same state: nothing new.
    await applyCreemEvent(cfg, e);
    await applyCreemEvent(cfg, ev("subscription.update", "past_due"));
    rows = await mails();
    expect(rows).toHaveLength(2);
  });

  it("the same event delivered twice at the same moment still sends one per owner (dedupe key)", async () => {
    const e = ev("subscription.past_due", "past_due");
    await Promise.all([applyCreemEvent(cfg, e), applyCreemEvent(cfg, e)]);
    expect((await mails()).map((r) => r.to)).toEqual(owners);
  });

  it("a cancellation says until when the plan lasts", async () => {
    await applyCreemEvent(cfg, ev("subscription.update", "scheduled_cancel"));
    const rows = await mails();
    expect(rows).toHaveLength(2);
    expect(rows[0]!.kind).toBe("billing_cancelled");
    expect(rows[0]!.subject).toBe("Platby s.r.o.: predplatné plánu Pro je zrušené");
    expect(rows[0]!.text).toContain("Plán platí do 19. novembra 2027");
  });

  it("expiry tells the owners the workspace is on Free now, naming the plan they had", async () => {
    await applyCreemEvent(cfg, ev("subscription.expired", "active"));
    const rows = await mails();
    expect(rows.map((r) => r.kind)).toEqual(["billing_ended", "billing_ended"]);
    expect(rows[0]!.subject).toBe("Platby s.r.o.: priestor prešiel na plán Free");
    expect(rows[0]!.text).toContain("Predplatné plánu Pro");
  });

  it("goes out in the owners' board language", async () => {
    await db.update(schema.projects).set({ defaultLocale: "en" }).where(eq(schema.projects.workspaceId, wsId));
    try {
      await applyCreemEvent(cfg, ev("subscription.update", "scheduled_cancel"));
      expect((await mails())[0]!.text).toContain("The plan lasts until 19 November 2027");
    } finally {
      await db.update(schema.projects).set({ defaultLocale: "sk" }).where(eq(schema.projects.workspaceId, wsId));
    }
  });

  it("nothing for changes the owners caused knowingly or that are good news (payment, renewal)", async () => {
    await applyCreemEvent(cfg, ev("subscription.paid", "active"));
    await applyCreemEvent(cfg, ev("subscription.update", "active"));
    expect(await mails()).toHaveLength(0);
  });

  it("the worker sends queued notices as Ozvi and retries a failure", async () => {
    await applyCreemEvent(cfg, ev("subscription.past_due", "past_due"));
    const fail = { sendMail: async () => { throw new Error("smtp down"); } } as never;
    expect(await accountTick(db, fail, { workspaceIds: [wsId] })).toEqual({ sent: 0, failed: 2 });
    let rows = await mails();
    expect(rows.every((r) => r.status === "queued" && r.attempts === 1 && r.lastError?.includes("smtp down"))).toBe(true);

    const sent: { to: string; subject: string; from: string }[] = [];
    const ok = { sendMail: async (m: { to: string; subject: string; from: string }) => { sent.push(m); } } as never;
    expect(await accountTick(db, ok, { workspaceIds: [wsId], now: new Date(Date.now() + 3600_000) })).toEqual({ sent: 2, failed: 0 });
    expect(sent.map((m) => m.to).sort()).toEqual(owners);
    expect(sent[0]!.from).toContain('"Ozvi"');
    rows = await mails();
    expect(rows.every((r) => r.status === "sent" && r.sentAt)).toBe(true);
  });
});
