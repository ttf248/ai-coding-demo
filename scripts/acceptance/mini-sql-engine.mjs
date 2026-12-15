import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";

export const cases = {
  "unknown-empty": async (query) => {
    await assert.rejects(
      async () => query("SELECT missing FROM a WHERE id = 90"),
      (e) =>
        e.line === 1 && e.column === 8 && /missing|column|列/i.test(e.message),
    );
  },
  "null-in-not": async (query) => {
    assert.deepEqual(
      (await query("SELECT id FROM a WHERE NOT (n IN (1, NULL))")).rows,
      [],
    );
    assert.deepEqual(
      (
        await query(
          "SELECT id FROM a WHERE NOT (n = 1) OR n IS NULL ORDER BY id",
        )
      ).rows,
      [{ id: 1 }, { id: 3 }],
    );
  },
  "empty-aggregate": async (query) => {
    assert.deepEqual(
      await query(
        "SELECT COUNT(*) AS k, SUM(n) AS s, AVG(n) AS m FROM a WHERE id = 90",
      ),
      { columns: ["k", "s", "m"], rows: [{ k: 0, s: null, m: null }] },
    );
  },
  "chained-outer-join": async (query) => {
    assert.deepEqual(
      (
        await query(
          "SELECT a.id, c.label FROM a LEFT JOIN b ON a.id=b.aid LEFT JOIN c ON b.cid=c.id ORDER BY a.id,c.label",
        )
      ).rows,
      [
        { id: 1, label: null },
        { id: 2, label: "F" },
        { id: 2, label: "G" },
        { id: 3, label: null },
      ],
    );
  },
  "group-page": async (query) => {
    assert.deepEqual(
      await query(
        "SELECT aid, SUM(cid) AS s FROM b GROUP BY aid HAVING COUNT(*) >= 1 ORDER BY s DESC, aid ASC LIMIT 1 OFFSET 1",
      ),
      { columns: ["aid", "s"], rows: [{ aid: 4, s: 11 }] },
    );
  },
};
export async function run(dir, id) {
  const { executeSQL } = await import(
    pathToFileURL(path.join(dir, "index.mjs"))
  );
  const tables = {
    a: [
      { id: 1, n: null },
      { id: 2, n: 1 },
      { id: 3, n: 2 },
    ],
    b: [
      { aid: 2, cid: 5 },
      { aid: 2, cid: 6 },
      { aid: 4, cid: 11 },
      { aid: 5, cid: 1 },
    ],
    c: [
      { id: 5, label: "F" },
      { id: 6, label: "G" },
    ],
  };
  await cases[id]((sql) => executeSQL(sql, structuredClone(tables)));
}
