import test from "node:test";
import assert from "node:assert/strict";
import { readJSON } from "../scripts/lib.mjs";
import { validateModelLineage } from "../scripts/model-lineage.mjs";
test("current catalog passes", () =>
  assert.deepEqual(validateModelLineage(readJSON("catalog/models.json")), []));
for (const [error, patch] of [
  ["unknown", (m) => (m.id = "unknown")],
  ["Mixed providers", (m) => (m.provider = "other")],
  ["Duplicate stage", (m) => (m.lineage.stage = "a")],
  ["Duplicate order", (m) => (m.lineage.order = 1)],
  ["Single-member", (_, models) => models.pop()],
  ["collides", (m) => (m.id = "family")],
]) {
  test("rejects " + error, () => {
    const models = ["a", "b"].map((id, i) => ({
      id,
      provider: "same",
      lineage: { id: "family", stage: id, order: i + 1, label: "Family" },
    }));
    patch(models[1], models);
    assert.match(validateModelLineage(models).join(" "), new RegExp(error));
  });
}
