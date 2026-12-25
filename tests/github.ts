import test from "node:test";
import assert from "node:assert/strict";
import { github, normalize } from "../app/github.ts";
const comment = {
  author: { login: "member", __typename: "User" },
  authorAssociation: "MEMBER",
  bodyText: "Can you test this?",
  createdAt: "2026-10-20",
  url: "https://github.com/example/repo/issues/1#comment",
};
const item = {
  url: "https://github.com/example/repo/pull/2",
  title: "Feature",
  updatedAt: "2026-10-21",
  repository: {
    nameWithOwner: "example/repo",
    defaultBranchRef: { name: "main" },
  },
  comments: {
    nodes: [
      comment,
      { ...comment, author: { login: "bot", __typename: "Bot" }, url: "bot" },
    ],
  },
  merged: false,
  baseRefName: "topic",
  reviews: { nodes: [] },
};
test("Maintainers, bots and topic branches remain distinguishable", () => {
  const row = normalize(item, "contributor");
  assert.equal(row.bot, "bot");
  assert.equal(row.question, true);
  assert.equal(row.branch, "topic");
  assert.equal(row.discussion, comment.url);
});
test("Overlapping search results produce one row", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      data: {
        search: {
          pageInfo: { hasNextPage: false },
          nodes: [item],
          issueCount: 1,
        },
      },
    }),
  );
  const result = await github("fake", "contributor");
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].mentioned, false);
});
