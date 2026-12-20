import { describe, expect, it } from "vitest";
import { keepRefusedCode } from "./EmailLogin";

const form = (code: string) => { const f = new FormData(); f.set("code", code); return f; };

describe("keepRefusedCode", () => {
  it("puts a refused code back so the field is not cleared", () => {
    expect(keepRefusedCode({ step: "code", email: "a@b.c", error: "Kód nesedí." }, form("123456")).code).toBe("123456");
  });
  it("forgets the code on success or a fresh e-mail step", () => {
    expect(keepRefusedCode({ step: "code", email: "a@b.c", info: "sent" }, form("123456")).code).toBeUndefined();
    expect(keepRefusedCode({ step: "email", error: "too many" }, form("123456")).code).toBeUndefined();
  });
});
