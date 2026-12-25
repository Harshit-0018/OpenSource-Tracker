import test from "node:test";
import assert from "node:assert/strict";
import { stats, checks, priorities, action, exportRows } from "../app/model.ts";
const pr = {
  repo: "foo/bar",
  title: "a",
  date: "",
  url: "https://github.com/foo/bar/pull/12",
  pr: true,
  status: "Open",
};
test("Draft, approval and merge counts are separate", () => {
  const s = stats([
    pr,
    { ...pr, status: "Draft" },
    { ...pr, status: "Merged" },
    { ...pr, review: "Approved" },
  ]);
  assert.deepEqual(
    [s.Submitted, s.Merged, s.Approved, s["Merge rate"]],
    [3, 1, 1, "33%"],
  );
});
test("Personal work is excluded and changes come first", () => {
  assert.deepEqual(
    priorities([
      pr,
      { ...pr, personal: true },
      { ...pr, review: "Changes requested" },
    ]).map((x) => x.a),
    ["Address requested changes", "Check review status"],
  );
});
test("Linked assignments are not suggested twice", () => {
  assert.equal(
    action({ ...pr, pr: false, assigned: true }, [{ ...pr, issue: pr.url }]),
    "",
  );
});
test("Ambiguous failures stay unclassified", () => {
  assert.deepEqual(
    ["CI", "pytest", "auto label"].map((x) => checks("FAILURE", [x])),
    ["CI failed", "Tests failed", "Automation failed"],
  );
});
test("CSV quotes and formula prefix", () =>
  assert.equal(exportRows([["=3", 'a"b']], true), '"\'=3","a""b"'));
