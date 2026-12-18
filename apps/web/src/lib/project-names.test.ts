import { describe, expect, it } from "vitest";
import { sameNameProject } from "./project-names";

describe("sameNameProject", () => {
  const list = [{ name: "Classly", slug: "classly" }, { name: "Rezervácie  Plus", slug: "rez" }];
  it("finds a project with the same name, whatever the case, accents or spaces", () => {
    expect(sameNameProject("classly", list)?.slug).toBe("classly");
    expect(sameNameProject(" rezervacie plus ", list)?.slug).toBe("rez");
  });
  it("says nothing for another name or a name too short to compare", () => {
    expect(sameNameProject("Classly 2", list)).toBeNull();
    expect(sameNameProject("c", list)).toBeNull();
    expect(sameNameProject("Classly", [])).toBeNull();
  });
});

