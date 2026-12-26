import test from "node:test";
import assert from "node:assert/strict";
import { cronAllowed, validDevice, syncGuard } from "../app/cloud.ts";
test("scheduled route requires configured bearer token", () => {
  const key = "a".repeat(32);
  assert.equal(cronAllowed(undefined, "Bearer undefined"), false);
  assert.equal(cronAllowed(key, null), false);
  assert.equal(cronAllowed(key, "Bearer " + key), true);
});
test("expired sessions and unrelated OAuth payloads cannot access notes", () => {
  const d = {
    kind: "device",
    generation: "a".repeat(64),
    expires: Date.now() + 5000,
  };
  assert.ok(validDevice(d));
  assert.ok(!validDevice({ ...d, kind: "flow" }));
  assert.ok(!validDevice({ ...d, expires: 0 }));
});
test("disconnect invalidates pending sync writes", () => {
  const row = { id: 1, auth_version: 3, session_hash: "abc" };
  assert.notEqual(syncGuard(row), syncGuard({ ...row, auth_version: 4 }));
});
