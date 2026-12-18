import { expect, test } from "@playwright/test";
import { consoleLogin, createProject, gotoNewProject } from "../lib/console";
import { email, uniq } from "../lib/env";
import { linkIn, lastMail } from "../lib/mail";

test.describe("console sign-in and first project", () => {
  test("new address: code e-mail → account → first project → board", async ({ page }) => {
    const me = email("owner");
    await consoleLogin(page, me);
    // A brand-new account lands on the "create your first project" page.
    await expect(page).toHaveURL(/\/app\/new/);
    const slug = uniq("proj").toLowerCase();
    await createProject(page, "E2E projekt", slug);
    // The first project also founded the workspace, named after it: the banner says so and links to rename it.
    const banner = page.getByRole("status").filter({ hasText: "Projekt E2E projekt je založený." });
    await expect(banner).toContainText("Podľa neho sme pomenovali aj váš priestor „E2E projekt“.");
    await expect(banner.getByRole("link", { name: "nastaveniach priestoru" })).toHaveAttribute("href", /\/app\/w\/[0-9a-f-]{36}\/settings$/);
    await page.getByRole("link", { name: "Otvoriť board" }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${slug}(/ideas)?$`));
    await expect(page.getByRole("heading", { level: 1, name: "Nápady" })).toBeVisible();
  });

  test("the app name typed before the page has finished loading stays in the new project form", async ({ page }) => {
    await consoleLogin(page, email("np-early"));
    await gotoNewProject(page);
    // A slow phone: the form is on screen (server-rendered, name field focused) before its JavaScript runs.
    let release!: () => void;
    const loaded = new Promise<void>((r) => { release = r; });
    await page.route("**/_next/static/chunks/**", async (route) => { await loaded; await route.continue(); });
    await page.goto("/app/new", { waitUntil: "commit" });
    await page.locator("#np-name").pressSequentially("Faktúry Plus");
    release();
    await page.waitForLoadState("load");
    await page.waitForLoadState("networkidle");
    await expect(page.getByLabel("Názov aplikácie")).toHaveValue("Faktúry Plus");
    // The address is suggested from it, as when typed after loading.
    await expect(page.getByLabel("Adresa boardu")).toHaveValue("faktury-plus");
    await page.unroute("**/_next/static/chunks/**");
  });

  test("the e-mailed link signs in only after a click (mail scanners cannot use it up)", async ({ page, request }) => {
    const me = email("link");
    await page.goto("/app/login");
    await page.getByLabel("E-mail").fill(me);
    await page.getByRole("button", { name: "Poslať kód" }).click();
    const link = linkIn((await lastMail(me)).text, /\/app\/login\/link\?t=/);
    expect(link).not.toBeNull();
    // A scanner's GET must not sign anyone in or spend the link.
    expect((await request.get(link!)).status()).toBe(200);
    await page.goto(link!);
    await page.getByRole("button", { name: "Prihlásiť sa" }).click();
    // A new account ends on /app/new (after /app redirects); wait for it so the next visit doesn't race it.
    await page.waitForURL(/\/app\/new/);
    await page.waitForLoadState("load");
    // Used once: a second visit says it is no longer valid.
    await page.goto(link!);
    await expect(page.getByText("Odkaz už neplatí")).toBeVisible();
  });

  test("a wrong code is refused and says so", async ({ page }) => {
    const me = email("wrong");
    await page.goto("/app/login");
    await page.getByLabel("E-mail").fill(me);
    await page.getByRole("button", { name: "Poslať kód" }).click();
    await page.getByLabel("Kód z e-mailu").fill("000000");
    await expect(page.getByText(/kód/i).and(page.getByRole("alert"))).toBeVisible();
    await expect(page).toHaveURL(/\/app\/login/);
    // The refused code stays in the field, selected, so a typo is fixed rather than retyped (QA 2026-11-20).
    const code = page.getByLabel("Kód z e-mailu");
    await expect(code).toHaveValue("000000");
    await expect.poll(() => code.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe(6);
  });

  test("@mobile a long e-mail address wraps on the code step instead of widening the page", async ({ page }) => {
    // Long but valid: the local part stays under 64 characters with the unique suffix.
    const me = email("a-long-mailbox-name-that-does-not-fit-yet");
    await page.goto("/app/login");
    await page.getByLabel("E-mail").fill(me);
    await page.getByRole("button", { name: "Poslať kód" }).click();
    await expect(page.getByLabel("Kód z e-mailu")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test("project address rules: reserved and taken slugs are refused", async ({ page }) => {
    await consoleLogin(page, email("slugs"));
    await gotoNewProject(page);
    await page.getByLabel("Názov aplikácie").fill("Rezervované");
    await page.getByLabel("Adresa boardu").fill("admin");
    await page.getByRole("button", { name: "Založiť projekt" }).click();
    // The error names the word and sits at the address field (not under the theme picker), which is marked invalid.
    const slug = page.getByLabel("Adresa boardu");
    await expect(page.locator("form").getByRole("alert")).toHaveText("Adresu „admin“ používa Ozvi. Zvoľte inú, napríklad s názvom vašej firmy.");
    await expect(slug).toHaveAttribute("aria-invalid", "true");
    await expect(slug).toHaveAccessibleDescription(/používa Ozvi/);
    const [field, alert, looks] = await Promise.all([slug.boundingBox(), page.locator("form").getByRole("alert").boundingBox(), page.getByRole("group", { name: "Vzhľad" }).boundingBox()]);
    expect(alert!.y).toBeGreaterThan(field!.y);
    expect(alert!.y).toBeLessThan(looks!.y);
    await expect(page).toHaveURL(/\/app\/new/);
  });

  test("a second project with the same name in the workspace is pointed out, not refused", async ({ page }) => {
    await consoleLogin(page, email("twins"));
    const first = uniq("twin").toLowerCase();
    await createProject(page, "Dvojča", first);
    await page.goto("/app/new");
    await page.getByLabel("Názov aplikácie").fill("dvojca");
    const hint = page.locator("form").getByRole("status").filter({ hasText: "V tomto priestore už je projekt" });
    await expect(hint).toContainText(`V tomto priestore už je projekt „Dvojča“ (e2e.localhost:3410/${first})`);
    await page.getByLabel("Názov aplikácie").fill("Dvojča 2");
    await expect(hint).toHaveCount(0);
  });

  test("a long project name is cut off in the phone drawer, with the full name on hover", async ({ page }) => {
    await consoleLogin(page, email("longname"));
    const name = "Veľmi dlhý názov projektu, ktorý sa do menu nezmestí";
    await createProject(page, name, uniq("long").toLowerCase());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu konzoly" });
    const link = drawer.getByRole("link", { name: new RegExp(name) });
    await expect(link).toHaveAttribute("title", name);
    // Measure the drawer once it has slid in: mid-animation it is only partly on screen (slow CI runners).
    await drawer.evaluate((d) => Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished)));
    const [box, inner] = [await drawer.boundingBox(), await link.boundingBox()];
    expect(inner!.x + inner!.width).toBeLessThanOrEqual(box!.x + box!.width);
    // Nothing in the drawer scrolls sideways.
    expect(await drawer.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  });

  test("the look presets are named in the console's language", async ({ page }) => {
    await consoleLogin(page, email("presets-en"));
    await page.goto("/app/new?hl=en");
    const look = page.getByRole("group", { name: "Look" });
    for (const name of ["Ozvi", "Graphite", "Forest", "Plum"]) await expect(look.getByText(name, { exact: true })).toBeVisible();
    await expect(look.getByText("Grafit", { exact: true })).toHaveCount(0);
  });
});
