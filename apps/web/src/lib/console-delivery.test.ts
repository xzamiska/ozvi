import { createDb, schema, withSystem } from "@ozvi/db";
import { presets } from "@ozvi/theme";
import { inArray, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.OZVI_SESSION_SECRET ??= "test-session-secret-0123456789abcdef";
process.env.OZVI_SECRET_KEY ??= "test-secret-key-0123456789abcdef-xyz";
process.env.DATABASE_URL ??= "postgres://ozvi:ozvi@localhost:5446/ozvi";
delete process.env.SMTP_URL;
delete process.env.ECOMAIL_API_KEY;

const { accountMailFailures, deliveriesOf, mailOf } = await import("./console");
const { issueLogin } = await import("./email-login");
const { invite } = await import("./workspace");
const { queueAccountMail } = await import("./email/account-mail");
type Ws = Parameters<typeof deliveriesOf>[0];

/**
 * The console's Delivery log shows invitations and sign-in codes next to board mail, without the code or the
 * link, and only those that concern this workspace.
 */
const db = createDb();
const up = await db.execute(sql`select 1`).then(() => true, () => false);
const tag = `dlog-${Date.now().toString(36)}`;
const mail = (who: string) => `${tag}-${who}@example.test`;
let wsA: Ws;
let wsB: Ws;
let owner: typeof schema.accounts.$inferSelect;

const login = (email: string, projectId: string | null = null) =>
  issueLogin({ db, email, projectId, linkBase: "https://ozvi.test/app/login/link", brand: { name: "Ozvi" }, locale: "sk" });

describe.skipIf(!up)("Delivery log: invitations and sign-in codes", () => {
  beforeAll(async () => {
    await withSystem(db, async (tx) => {
      const [a] = await tx.insert(schema.workspaces).values({ slug: `${tag}-a`, name: "Priestor A", plan: "free" }).returning();
      const [b] = await tx.insert(schema.workspaces).values({ slug: `${tag}-b`, name: "Priestor B", plan: "free" }).returning();
      const [pa] = await tx.insert(schema.projects).values({ workspaceId: a!.id, slug: `${tag}-a`, name: "Board A", theme: presets.ozvi, emailLogin: true }).returning();
      const [pb] = await tx.insert(schema.projects).values({ workspaceId: b!.id, slug: `${tag}-b`, name: "Board B", theme: presets.ozvi, emailLogin: true }).returning();
      wsA = { id: a!.id, projects: [{ id: pa!.id, name: "Board A" }] } as unknown as Ws;
      wsB = { id: b!.id, projects: [{ id: pb!.id, name: "Board B" }] } as unknown as Ws;
      owner = (await tx.insert(schema.accounts).values({ email: mail("owner") }).returning())[0]!;
      const [other] = await tx.insert(schema.accounts).values({ email: mail("other") }).returning();
      await tx.insert(schema.workspaceMembers).values([{ workspaceId: a!.id, accountId: owner!.id, role: "owner" }, { workspaceId: b!.id, accountId: other!.id, role: "owner" }]);
    });
  });
  afterAll(async () => {
    if (!wsA) return;
    await withSystem(db, async (tx) => {
      await tx.delete(schema.workspaces).where(inArray(schema.workspaces.id, [wsA.id, wsB.id]));
      await tx.delete(schema.accounts).where(like(schema.accounts.email, `${tag}-%`));
      await tx.delete(schema.accountEmails).where(like(schema.accountEmails.to, `${tag}-%`));
      await tx.delete(schema.loginCodes).where(like(schema.loginCodes.email, `${tag}-%`));
    });
  });

  it("lists the invitation, members' and invitees' console codes and the board's codes; never the code itself", async () => {
    await invite(owner, wsA.id, mail("invitee"), "member", "sk");
    await login(mail("owner"));
    await login(mail("invitee"));
    await login(mail("guest"), wsA.projects[0]!.id);
    await login(mail("stranger"));
    await login(mail("other"));
    await login(mail("guest-b"), wsB.projects[0]!.id);

    const { mails } = await deliveriesOf(wsA);
    const ours = mails.filter((m) => m.to.startsWith(tag));
    const seen = ours.map((m) => `${m.kind} ${m.to.replace(`${tag}-`, "")} ${m.project ?? "-"}`).sort();
    expect(seen).toEqual([
      "invite invitee@example.test -",
      "login guest@example.test Board A",
      "login invitee@example.test -",
      "login owner@example.test -",
    ]);
    for (const m of ours) {
      // No SMTP in tests: logged as not sent, with the reason.
      expect(m.status).toBe("skipped");
      expect(m.subject).not.toMatch(/\d{6}/);
    }
    expect(ours.find((m) => m.kind === "login")!.subject).toContain("••••••");
    expect(ours.find((m) => m.kind === "invite")!.subject).toBe("Pozvánka do priestoru Priestor A v Ozvi");

    // The detail keeps no body (code, sign-in or invitation link); another workspace cannot open it.
    const detail = await mailOf(wsA, ours.find((m) => m.kind === "invite")!.id);
    expect(detail).toMatchObject({ html: "", text: "", project: null, to: mail("invitee") });
    expect(await mailOf(wsB, ours[0]!.id)).toBeNull();

    // Workspace B sees its own member's console code and its board's code, nothing of A.
    const b = (await deliveriesOf(wsB)).mails.filter((m) => m.to.startsWith(tag)).map((m) => m.to.replace(`${tag}-`, "")).sort();
    expect(b).toEqual(["guest-b@example.test", "other@example.test"]);
  });

  it("a member's console codes from before they joined are not this workspace's business", async () => {
    const late = mail("late");
    const [acc] = await db.insert(schema.accounts).values({ email: late }).returning();
    await login(late);
    await db.insert(schema.workspaceMembers).values({ workspaceId: wsA.id, accountId: acc!.id, role: "member" });
    expect((await deliveriesOf(wsA)).mails.filter((m) => m.to === late)).toHaveLength(0);
    await login(late);
    expect((await deliveriesOf(wsA)).mails.filter((m) => m.to === late)).toHaveLength(1);
  });

  it("the problems filter includes workspace mail that failed or was not sent, and billing notices show with their body", async () => {
    await queueAccountMail(db, [{ workspaceId: wsA.id, to: mail("owner"), kind: "billing_payment_failed", subject: "Priestor A: platba", html: "<p>x</p>", text: "x", dedupeKey: `${tag}-bill` }]);
    const all = (await deliveriesOf(wsA)).mails.filter((m) => m.to.startsWith(tag));
    const bill = all.find((m) => m.kind === "billing_payment_failed")!;
    expect(bill).toMatchObject({ status: "queued", project: null });
    expect(await mailOf(wsA, bill.id)).toMatchObject({ html: "<p>x</p>", text: "x" });
    const problems = (await deliveriesOf(wsA, { problems: true })).mails.filter((m) => m.to.startsWith(tag));
    expect(problems.some((m) => m.kind === "billing_payment_failed")).toBe(false);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((m) => m.status === "skipped")).toBe(true);
  });

  it("failed workspace mail counts toward the Delivery badge, only in its own workspace", async () => {
    const since = new Date(Date.now() - 60_000);
    const before = await accountMailFailures(wsA.id, since);
    await withSystem(db, (tx) => tx.insert(schema.accountEmails).values({ workspaceId: wsA.id, to: mail("owner"), kind: "usage_emails_100", subject: "x", status: "failed", lastError: "550" }));
    expect(await accountMailFailures(wsA.id, since)).toBe(before + 1);
    expect(await accountMailFailures(wsB.id, since)).toBe(0);
  });
});
