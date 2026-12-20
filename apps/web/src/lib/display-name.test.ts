import { describe, expect, it } from "vitest";
import { appName, avatarSeed, checkBoardName, looksLikeEmail, NAME_MAX, publicName, shownName } from "./display-name";

describe("checkBoardName (untrusted text typed on the board)", () => {
  it("tidies spaces and keeps the name as typed", () => {
    expect(checkBoardName("  Jana   Nováková ")).toEqual({ ok: true, name: "Jana Nováková" });
    expect(checkBoardName("Žofia Ďurčeková 🌻")).toEqual({ ok: true, name: "Žofia Ďurčeková 🌻" });
  });

  it("empty or not a string = no name", () => {
    expect(checkBoardName("   ")).toEqual({ ok: true, name: null });
    expect(checkBoardName(null)).toEqual({ ok: true, name: null });
    expect(checkBoardName(new File([], "x"))).toEqual({ ok: true, name: null });
  });

  it("drops hidden and direction-changing characters and line breaks", () => {
    expect(checkBoardName("Ja​na‮⁦ Dev")).toEqual({ ok: true, name: "Jana Dev" });
    expect(checkBoardName("Jana\nDev\r\t\u0000x y")).toEqual({ ok: true, name: "Jana Dev x y" });
    // Decomposed letters are stored composed (one "á", not "a" + accent).
    expect(checkBoardName("Jána")).toEqual({ ok: true, name: "Jána" });
  });

  it("refuses markup characters instead of silently changing the name", () => {
    expect(checkBoardName("<b>Jana</b>")).toEqual({ ok: false, error: "chars" });
    expect(checkBoardName("Jana <script>")).toEqual({ ok: false, error: "chars" });
  });

  it("limits length in characters, not UTF-16 units", () => {
    expect(checkBoardName("a".repeat(NAME_MAX))).toEqual({ ok: true, name: "a".repeat(NAME_MAX) });
    expect(checkBoardName("a".repeat(NAME_MAX + 1))).toEqual({ ok: false, error: "long" });
    expect(checkBoardName("😀".repeat(NAME_MAX))).toEqual({ ok: true, name: "😀".repeat(NAME_MAX) });
  });

  it("refuses an e-mail address: the name is public", () => {
    expect(checkBoardName("jana@firma.sk")).toEqual({ ok: false, error: "email" });
    expect(checkBoardName("Jana (jana.novak@firma.sk)")).toEqual({ ok: false, error: "email" });
    expect(checkBoardName("Jana @ Firma")).toEqual({ ok: true, name: "Jana @ Firma" });
  });
});

describe("appName (SSO / OIDC / console)", () => {
  it("tidies and caps instead of refusing (the app is the source of truth)", () => {
    expect(appName("  Jana‮ Dev ")).toBe("Jana Dev");
    expect([...appName("x".repeat(500))!]).toHaveLength(NAME_MAX);
  });
  it("an e-mail address, empty or non-string is no name", () => {
    expect(appName("jana@firma.sk")).toBeNull();
    expect(appName("   ")).toBeNull();
    expect(appName(42)).toBeNull();
    expect(appName(undefined)).toBeNull();
  });
});

describe("showing people: never another person's e-mail publicly", () => {
  const anon = { id: null, team: false };
  const customer = { id: "me", team: false };
  const team = { id: "t", team: true };
  const nameless = { id: "p1", name: null, email: "peter@firma.sk" };
  const named = { id: "p2", name: "Peter Malý", email: "peter@firma.sk" };
  const emailAsName = { id: "p3", name: "peter@firma.sk", email: "peter@firma.sk" };

  it("customers and visitors see the name, or the generic fallback (null) without one", () => {
    for (const viewer of [anon, customer]) {
      expect(shownName(named, viewer, "Vy")).toBe("Peter Malý");
      expect(shownName(nameless, viewer, "Vy")).toBeNull();
      // Imported or older data that stored the address as the name: still no address.
      expect(shownName(emailAsName, viewer, "Vy")).toBeNull();
    }
  });

  it("the person sees themself as 'You', the team sees the e-mail", () => {
    expect(shownName({ ...nameless, id: "me" }, customer, "Vy")).toBe("Vy");
    expect(shownName(nameless, team, "Vy")).toBe("peter@firma.sk");
    expect(shownName(named, team, "Vy")).toBe("Peter Malý");
  });

  it("nothing shown to a customer contains an address", () => {
    for (const p of [nameless, named, emailAsName]) {
      for (const viewer of [anon, customer]) {
        const label = shownName(p, viewer, "Vy");
        expect(label === null || !looksLikeEmail(label)).toBe(true);
        const seed = avatarSeed(p, viewer.team);
        expect(seed === null || !looksLikeEmail(seed)).toBe(true);
      }
    }
    expect(publicName("peter@firma.sk")).toBeNull();
    expect(publicName(" Peter ")).toBe("Peter");
  });

  it("avatar initials come from the e-mail only for the team", () => {
    expect(avatarSeed(nameless, true)).toBe("peter@firma.sk");
    expect(avatarSeed(nameless, false)).toBeNull();
    expect(avatarSeed(named, false)).toBe("Peter Malý");
  });
});
