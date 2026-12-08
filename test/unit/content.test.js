import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { checkVariant, checkVariants, orderWork, variantPath } from "../../src/lib/variants.js";
import { encodeEmail, decodeEmail } from "../../src/lib/email.js";
import { moreWork, isPublic } from "../../src/lib/repos.js";

const dir = (p) => new URL(`../../src/${p}/`, import.meta.url);
const load = (p) => readdirSync(dir(p)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(new URL(f, dir(p)))));
const work = load("content/work");
const variants = load("variants");
const manifest = JSON.parse(readFileSync(new URL("../../public/resume/manifest.json", import.meta.url)));
const resumeIds = manifest.versions.map((v) => v.id);
const workIds = work.map((w) => w.id);

describe("work items", () => {
  it.each(work.map((w) => [w.id, w]))("%s has the general fields", (_, w) => {
    expect(w.title).toBeTruthy();
    expect(["bars", "network", "wave"]).toContain(w.visual);
    expect(w.proof.value && w.proof.label).toBeTruthy();
    for (const k of ["problem", "build", "proof"]) expect(w.case[k]).toBeTruthy();
    if (w.repo !== null) expect(w.repo).toMatch(/^https:\/\/github\.com\//);
  });
});

describe("variants", () => {
  it("the shipped variants are valid", () => {
    expect(() => checkVariants(variants, workIds, resumeIds)).not.toThrow();
    expect(variants.map((v) => v.id).sort()).toEqual(["ai-tooling", "backend", "infra", "main"]);
  });
  const base = { id: "x", role: "x", slug: "abc234", resume: resumeIds[0], work: [workIds[0]], hero: "h", about: ["a"] };
  it("accepts a good variant", () => expect(checkVariant(base, workIds, resumeIds)).toEqual([]));
  it.each([
    [{ slug: "AB" }, "slug"], [{ slug: "abc/../x" }, "slug"], [{ resume: "nope" }, "unknown resume"],
    [{ work: [] }, "work list empty"], [{ work: ["nope"] }, "unknown work"], [{ work: [workIds[0], workIds[0]] }, "repeat"],
    [{ hero: " " }, "hero"], [{ about: [] }, "about"], [{ id: "" }, "id missing"], [{ role: "" }, "role missing"],
    [{ id: "main", slug: "abc234" }, "main has no slug"],
  ])("rejects %o", (patch, msg) => {
    expect(checkVariant({ ...base, ...patch }, workIds, resumeIds).join(" ")).toContain(msg);
  });
  it("rejects a non-object", () => expect(checkVariant(null, [], [])).toEqual(["not an object"]));
  it("rejects repeated slugs, repeated ids and a missing main", () => {
    const m = { ...base, id: "main", slug: null };
    expect(() => checkVariants([m, base, { ...base, id: "y" }], workIds, resumeIds)).toThrow(/slug repeated/);
    expect(() => checkVariants([m, base, { ...base, slug: "zzz999" }], workIds, resumeIds)).toThrow(/id repeated/);
    expect(() => checkVariants([base], workIds, resumeIds)).toThrow(/exactly one main/);
    expect(() => checkVariants([m, { ...m }], workIds, resumeIds)).toThrow(/exactly one main/);
  });
  it("orders work and makes paths", () => {
    const v = { ...base, work: ["saola", "kumodesu"] };
    expect(orderWork(v, work).map((w) => w.id)).toEqual(["saola", "kumodesu"]);
    expect(orderWork({ work: ["ghost"] }, work)).toEqual([]);
    expect(variantPath({ id: "main" })).toBe("/");
    expect(variantPath({ id: "x", slug: "abc234" })).toBe("/r/abc234/");
  });
});

describe("email", () => {
  it("round trips and hides the address", () => {
    const e = encodeEmail("first.last", "example.com");
    expect(JSON.stringify(e)).not.toContain("example.com");
    expect(JSON.stringify(e)).not.toContain("first.last");
    expect(decodeEmail(e.u, e.d)).toBe("first.last@example.com");
  });
});

describe("more work", () => {
  const r = (name, o = {}) => ({ name, private: false, visibility: "public", topics: ["portfolio"], html_url: `https://github.com/x/${name}`, pushed_at: "2026-01-01T00:00:00Z", ...o });
  it("keeps public topic repos, newest first", () => {
    const { list, refused } = moreWork(
      [r("a", { pushed_at: "2026-01-01" }), r("b", { pushed_at: "2026-03-01" }), r("c", { topics: [] }), r("d", { private: true, visibility: "private" }), r("e", { fork: true }), r("f", { archived: true }), r("Saola"), r("site")],
      { topic: "portfolio", exclude: ["site"], lead: ["saola"] },
    );
    expect(list.map((x) => x.name)).toEqual(["b", "a"]);
    expect(refused).toEqual(["d"]);
    expect(list[0]).toMatchObject({ url: "https://github.com/x/b", description: "", language: null });
  });
  it("isPublic needs both fields", () => {
    expect(isPublic({ private: false, visibility: "public" })).toBe(true);
    expect(isPublic({ private: false, visibility: "internal" })).toBe(false);
    expect(isPublic({ private: true, visibility: "public" })).toBe(false);
    expect(isPublic(null)).toBe(false);
  });
});
