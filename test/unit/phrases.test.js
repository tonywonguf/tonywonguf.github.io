// The cases come from the Rust tests of the original rules (tonywonguf/saola, rules.rs).
import { describe, it, expect } from "vitest";
import { RULES, applyRules, norm, parseRules } from "../../src/lib/phrases.js";

const rules = parseRules(RULES);
const fix = (line, r = rules) => applyRules(line, r).text;

describe("norm", () => {
  it("keeps letters, digits and an apostrophe inside the word", () => {
    expect(norm("Don't,")).toBe("don't");
    expect(norm("'quoted'")).toBe("quoted");
    expect(norm("Élan-42!")).toBe("élan42");
    expect(norm("--")).toBe("");
  });
});

describe("parseRules", () => {
  it("skips comments, empty lines and lines with no result", () => {
    expect(parseRules("# a => b\n\nno arrow\n => x\nfoo =>\n  foo bar => Baz  ")).toEqual([{ from: ["foo", "bar"], to: "Baz", anchored: false }]);
  });
  it("splits at the first arrow", () => {
    expect(parseRules("a => b => c")).toEqual([{ from: ["a"], to: "b => c", anchored: false }]);
  });
  it("needs no space around the arrow", () => {
    expect(parseRules("foo=>Bar")).toEqual([{ from: ["foo"], to: "Bar", anchored: false }]);
  });
  it("puts longer phrases first", () => {
    expect(parseRules("a => 1\nb c d => 3\nb c => 2").map((r) => r.to)).toEqual(["3", "2", "1"]);
  });
  it("keeps the first of two rules for the same phrase", () => {
    const r = parseRules("foo bar => First\nfoo  bar => Second");
    expect(r).toHaveLength(1);
    expect(fix("a foo bar b", r)).toBe("a First b");
  });
  it("a rule for the start of a sentence and a free rule for the same word both stay", () => {
    const r = parseRules("^ foo => Start\nfoo => Free\nbar => Other");
    expect(r).toHaveLength(3);
    expect(fix("foo and foo", r)).toBe("Start and Free");
  });
  it("a caret with no space still ties the rule to the start", () => {
    const r = parseRules("^except => accept\nexcept for => except for");
    expect(fix("Except it works", r)).toBe("Accept it works");
    expect(fix("it works except it fails", r)).toBe("it works except it fails");
  });
});

describe("applyRules with the built-in rules", () => {
  it.each([
    ["joins split names", "can you add a task hive? and open Claude code.", "can you add a Taskhive? and open Claude Code."],
    ["skill heard as scale", "Is there a scale for the cargo CLI?", "Is there a skill for the cargo CLI?"],
    ["scale at the start of a sentence", "it is doing the scale test. Scales are good", "it is doing the skill test. Skills are good"],
    ["except as a full line", "Except.", "Accept."],
    ["except after a filler word", "Uh except all five.", "Uh accept all five."],
    ["except at the start", "Except it looks good.", "Accept it looks good."],
    ["except before a comma", "Except, also about that inbox.", "Accept, also about that inbox."],
    ["except after a sentence and a filler word", "all good. Yeah, except that task", "all good. Yeah, accept that task"],
    ["except after a colon", "one thing: except it", "one thing: accept it"],
    ["except after a lone dash", "- except it", "- accept it"],
    ["criteria", "all those accepting criteria", "all those acceptance criteria"],
    ["double spaces", "add a task  hive now", "add a Taskhive now"],
    ["a tab", "add a task\thive now", "add a Taskhive now"],
    ["all capitals", "open CLOUD CODE now", "open Claude Code now"],
    ["all capitals, one word out", "TASK HIVE is good", "Taskhive is good"],
    ["one heard letter is not a capital word", "use T mux here", "use tmux here"],
    ["one heard letter at the start", "T mux is good", "tmux is good"],
    ["a heard capital stays", "Tea mux is good", "Tmux is good"],
    ["punctuation around the phrase", '"Clawed agent view," he said', '"Claude agent view," he said'],
    ["a comma inside a phrase of the same length", "(claude, code)", "(Claude, Code)"],
    ["a longer phrase wins", "cloud agent view", "Claude agent view"],
  ])("%s", (_, heard, text) => expect(fix(heard)).toBe(text));

  it.each([
    "Is there any way to give the ability to another agent, I parked it in the cloud backup, max height",
    "it runs at scale, so scale up on a scale of 1 to 10",
    "It is in the cloud. Agents run there.",
    "we scale the service",
    "everything works except the paste",
    "Except for the logs, it is done",
    "it is fine, except when it hangs",
    "the last word is cloud",
  ])("leaves this line alone: %s", (line) => {
    const { text, parts } = applyRules(line, rules);
    expect(text).toBe(line);
    expect(parts.some((p) => p.fixed)).toBe(false);
  });
});

describe("capital letters", () => {
  it("two heard letters are enough for a capital word", () => {
    expect(fix("Ab and ab", parseRules("ab => cd"))).toBe("Cd and cd");
  });
});

describe("parts", () => {
  it("gives one part for each word or phrase, in order, and marks the fixed ones", () => {
    expect(applyRules("ask cloud code to merge", rules).parts).toEqual([
      { heard: "ask", text: "ask", fixed: false },
      { heard: "cloud code", text: "Claude Code", fixed: true },
      { heard: "to", text: "to", fixed: false },
      { heard: "merge", text: "merge", fixed: false },
    ]);
  });
  it("an empty line has no parts", () => {
    expect(applyRules("  ", rules)).toEqual({ text: "", parts: [] });
  });
});
