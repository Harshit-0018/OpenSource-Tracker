import test from "node:test";
import assert from "node:assert/strict";
import { publicSync } from "../app/public.ts";
test("Public mode deduplicates mentions and links closing issues", async (t) => {
  const item = {
    html_url: "https://github.com/acme/tool/pull/2",
    updated_at: "2026-12-01",
    state: "open",
    pull_request: {},
    title: "Patch",
  };
  t.mock.method(globalThis, "fetch", async (url: string) =>
    Response.json(
      url.includes("search/issues")
        ? { items: [item], total_count: 1 }
        : url.includes("check-runs")
          ? { total_count: 1, check_runs: [{ conclusion: "success" }] }
          : url.includes("?")
            ? []
            : { base: { ref: "main" }, body: "Fixes #1", head: { sha: "abc" } },
    ),
  );
  const { rows } = await publicSync("example");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].issue, "https://github.com/acme/tool/issues/1");
  assert.equal(rows[0].ci, "Passed");
  assert.equal(rows[0].mentioned, false);
});
test("Malformed profiles are rejected before network access", async () => {
  await assert.rejects(publicSync("../x"));
});
