import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { checkVariant, checkVariants, orderWork, variantPath } from "../../src/lib/variants.js";
import { encodeEmail, decodeEmail } from "../../src/lib/email.js";
import { moreWork, isPublic } from "../../src/lib/repos.js";
import { KINDS } from "../../src/lib/visuals.js";
import { sourceLabel } from "../../src/lib/source.js";
import { isLocalHost, countEndpoint, loadCounter } from "../../src/lib/analytics.js";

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
    expect(KINDS).toContain(w.visual.type);
    expect(w.proof.value && w.proof.label).toBeTruthy();
    for (const k of ["oneLine", "problem", "built"]) expect(typeof w[k] === "string" && w[k].length > 20).toBe(true);
    expect(Array.isArray(w.how) && w.how.length > 0).toBe(true);
    expect(Array.isArray(w.stack) && w.stack.length > 0).toBe(true);
    if (w.repo !== null) expect(w.repo).toMatch(/^https:\/\/github\.com\/tonywonguf\//);
  });
  it.each(work.map((w) => [w.id, w]))("%s proof source is a permalink at a full commit", (_, w) => {
    const s = w.proof.source;
    expect(s.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(s.url.startsWith(`https://github.com/${s.repo}/blob/${s.commit}/${s.file}`)).toBe(true);
    const m = s.url.match(/#L(\d+)(?:-L(\d+))?$/);
    expect(m).not.toBeNull();
    expect(s.lines).toContain(Number(m[1]));
    expect(sourceLabel(s)).toBe(`${s.file}, line ${m[1]}${m[2] ? ` to ${m[2]}` : ""} (${s.commit.slice(0, 7)})`);
  });
});

describe("variants", () => {
  it("the shipped variants are valid", () => {
    expect(() => checkVariants(variants, workIds, resumeIds)).not.toThrow();
    expect(variants.map((v) => v.id).sort()).toEqual(["ai-tooling", "backend", "infra", "main"]);
  });
  const base = { id: "x", role: "x", slug: "abc234", resume: "cv", work: [workIds[0]], hero: "h", about: ["a"] };
  it("accepts a good variant", () => expect(checkVariant(base, workIds, ["cv"])).toEqual([]));
  it.each([
    [{ slug: "AB" }, "slug"], [{ slug: "abc/../x" }, "slug"], [{ resume: "nope" }, "unknown resume"],
    [{ work: [] }, "work list empty"], [{ work: ["nope"] }, "unknown work"], [{ work: [workIds[0], workIds[0]] }, "repeat"],
    [{ hero: " " }, "hero"], [{ about: [] }, "about"], [{ id: "" }, "id missing"], [{ role: "" }, "role missing"],
    [{ id: "main", slug: "abc234" }, "main has no slug"],
  ])("rejects %o", (patch, msg) => {
    expect(checkVariant({ ...base, ...patch }, workIds, ["cv"]).join(" ")).toContain(msg);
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

describe("resume manifest", () => {
  it("each version has a preview picture per page and a dated version id", () => {
    for (const v of manifest.versions) {
      expect(v.file).toBe(`TonyWong_Resume-${v.id}.pdf`);
      expect(v.version).toBe(`${v.date}-${v.id}`);
      expect(v.preview).toHaveLength(v.pages);
    }
  });
  it("the site offers no resume, and no old file stays in the folder", () => {
    expect(resumeIds).toEqual([]);
    expect(variants.map((v) => v.resume)).toEqual(variants.map(() => null));
    expect(readdirSync(new URL("../../public/resume", import.meta.url))).toEqual(["manifest.json"]);
  });
  it("a variant can have no resume, but not a missing field", () => {
    const v = { id: "x", role: "x", slug: "abc234", work: [workIds[0]], hero: "h", about: ["a"] };
    expect(checkVariant({ ...v, resume: null }, workIds, [])).toEqual([]);
    expect(checkVariant(v, workIds, [])).toEqual(["unknown resume undefined"]);
  });
});

describe("page counts (GoatCounter)", () => {
  const ep = "https://tonyyywwwong.goatcounter.com/count";
  it.each([
    ["localhost", "http:"], ["127.0.0.1", "http:"], ["0.0.0.0", "http:"], ["[::1]", "http:"],
    ["192.168.1.20", "http:"], ["10.0.0.5", "http:"], ["172.16.4.1", "http:"], ["172.31.0.1", "http:"],
    ["169.254.1.1", "http:"], ["site.localhost", "http:"], ["", "file:"], ["tonywonguf.github.io", "file:"],
  ])("%s %s is local", (h, p) => expect(isLocalHost(h, p)).toBe(true));
  it.each([["tonywonguf.github.io"], ["172.15.0.1"], ["172.32.0.1"], ["11.0.0.1"], ["127x.example"]])("%s is not local", (h) =>
    expect(isLocalHost(h, "https:")).toBe(false));
  it("counts only with a GoatCounter https endpoint and a public host", () => {
    const pub = { hostname: "tonywonguf.github.io", protocol: "https:" };
    expect(countEndpoint(ep, pub)).toBe(ep);
    expect(countEndpoint(ep, { hostname: "localhost", protocol: "http:" })).toBeNull();
    expect(countEndpoint("", pub)).toBeNull();
    expect(countEndpoint("//gc.zgo.at/count", pub)).toBeNull();
    expect(countEndpoint("http://tonyyywwwong.goatcounter.com/count", pub)).toBeNull();
    expect(countEndpoint("https://evil.example/count", pub)).toBeNull();
    expect(countEndpoint("https://x.goatcounter.com/count?x", pub)).toBeNull();
  });
  it("adds one self-hosted script with the endpoint, or nothing", () => {
    const made = [];
    const doc = (content) => ({
      querySelector: () => (content === undefined ? null : { content }),
      createElement: () => ({ dataset: {} }),
      head: { appendChild: (s) => made.push(s) },
    });
    const s = loadCounter(doc(ep), { hostname: "tonywonguf.github.io", protocol: "https:" });
    expect(s).toMatchObject({ async: true, src: "/gc/count.js", dataset: { goatcounter: ep } });
    expect(made).toHaveLength(1);
    expect(loadCounter(doc(ep), { hostname: "localhost", protocol: "http:" })).toBeNull();
    expect(loadCounter(doc(undefined), { hostname: "tonywonguf.github.io", protocol: "https:" })).toBeNull();
    expect(made).toHaveLength(1);
  });
  it("the site config has the site code", () => {
    const site = JSON.parse(readFileSync(new URL("../../src/content/site.json", import.meta.url)));
    expect(site.analytics.goatcounter).toBe("tonyyywwwong");
  });
});
