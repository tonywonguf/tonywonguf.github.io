import { test } from "node:test";
import assert from "node:assert/strict";
import { rank, tokens, SKILLS } from "../src/router.mjs";

test("tokens lowercases, drops stop words and short words, and folds a plural s", () => {
  assert.deepEqual(tokens("How do I fix my Failing TESTS?"), [
    "fix",
    "failing",
    "test",
  ]);
  assert.deepEqual(tokens("a b class"), ["class"]);
  assert.deepEqual(tokens("bugs pass"), ["bugs", "pass"]);
  assert.deepEqual(tokens("access"), ["access"]);
});

test("rank puts the skill that fits the task first", () => {
  const cases = {
    "my tests pass but I am not sure they catch bugs": "mutation-testing",
    "screen reader contrast problems on the signup page":
      "accessibility-engineering",
    "the kafka consumer has high latency": "kafka-tuning-advisor",
    "write the failing test first": "tdd",
    "find leaked secrets and vulnerabilities in the API": "security-audit",
    "trust policy for an IAM role": "aws-iam",
  };
  for (const [q, want] of Object.entries(cases))
    assert.equal(rank(q)[0]?.name, want, q);
});

test("rank returns at most the limit, best first, only positive scores", () => {
  const hits = rank("test the code and review the change", SKILLS, 3);
  assert.equal(hits.length, 3);
  for (let i = 1; i < hits.length; i++)
    assert.ok(hits[i - 1].score >= hits[i].score);
  assert.ok(hits.every((h) => h.score > 0));
  assert.equal(rank("test", SKILLS, 1).length, 1);
});

test("rank returns nothing for words that no skill has", () => {
  assert.deepEqual(rank("zebra xylophone"), []);
  assert.deepEqual(rank(""), []);
});

test("a rare word counts more than a common word, and a repeated word counts more", () => {
  const skills = [
    ["one", "alpha common"],
    ["two", "beta common"],
    ["three", "gamma common"],
    ["four", "alpha alpha common"],
  ];
  const hits = rank("beta common", skills, 4);
  assert.equal(hits[0].name, "two");
  assert.equal(hits.length, 4);
  assert.equal(rank("alpha", skills, 4)[0].name, "four");
});

test("a word typed twice in the task counts one time", () => {
  assert.deepEqual(rank("kafka kafka latency"), rank("kafka latency"));
});

test("equal scores keep a fixed order by name", () => {
  const skills = [
    ["b", "same words"],
    ["a", "same words"],
  ];
  assert.deepEqual(
    rank("same", skills).map((h) => h.name),
    ["a", "b"],
  );
});

test("a longer description lowers the score of the same word count", () => {
  const skills = [
    ["short", "cache"],
    ["long", "cache with many other words here"],
    ["x", "other"],
  ];
  const [a, b] = rank("cache", skills, 2);
  assert.equal(a.name, "short");
  assert.ok(a.score > b.score);
});

test("the score is BM25 with k1 1.2 and b 0.75", () => {
  // 4 documents of 2 tokens each; "beta" is in 1 of them, once.
  const skills = [
    ["one", "alpha"],
    ["two", "beta"],
    ["three", "gamma"],
    ["four", "delta"],
  ];
  const idf = Math.log(1 + (4 - 1 + 0.5) / (1 + 0.5));
  const want = (idf * 1 * 2.2) / (1 + 1.2);
  assert.ok(Math.abs(rank("beta", skills)[0].score - want) < 1e-9);
});
