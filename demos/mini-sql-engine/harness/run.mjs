import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const HARNESS_DIR = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_FILE = path.join(HARNESS_DIR, "fixtures", "company.json");

async function runCase(id, fn) {
  const t0 = Date.now();
  try {
    await fn();
    return { id, status: "passed", durationMs: Date.now() - t0, message: "" };
  } catch (err) {
    return {
      id,
      status: "failed",
      durationMs: Date.now() - t0,
      message: err?.stack || err?.message || String(err),
    };
  }
}

export async function evaluate({ targetDir, suite }) {
  const indexEntry = path.join(targetDir, "index.mjs");
  const cliEntry = path.join(targetDir, "cli.mjs");
  if (!fs.existsSync(indexEntry)) {
    return suite.cases.map((c) => ({
      id: c.id,
      status: "failed",
      durationMs: 0,
      message: `Missing required entry file: ${indexEntry}`,
    }));
  }
  const tables = JSON.parse(fs.readFileSync(FIXTURE_FILE, "utf8"));
  const mod = await import(`${pathToFileURL(indexEntry).href}?t=${Date.now()}`);
  const { executeSQL } = mod;
  const results = [];

  results.push(
    await runCase("select-projection-expr", async () => {
      const res = executeSQL(
        `-- compute annual base
         select id, name as emp_name, salary * 12 + 10 as annual
         from employees
         where id = 101;`,
        tables,
      );
      assert.deepEqual(res.columns, ["id", "emp_name", "annual"]);
      assert.equal(res.rows.length, 1);
      assert.deepEqual(res.rows[0], { id: 101, emp_name: "Alice", annual: 1450 });
    }),
  );

  results.push(
    await runCase("where-precedence-like-in", async () => {
      const res = executeSQL(
        `SELECT name FROM employees
         WHERE (city = 'Shanghai' AND salary >= 100)
            OR name = 'D''Artagnan'
            OR name LIKE 'Ev_'
         ORDER BY id ASC`,
        tables,
      );
      assert.deepEqual(
        res.rows.map((r) => r.name),
        ["Alice", "D'Artagnan", "Eve"],
      );
      const inRes = executeSQL(
        `SELECT id FROM employees WHERE city IN ('Beijing', 'Shenzhen') AND NOT (salary < 105) ORDER BY id ASC`,
        tables,
      );
      assert.deepEqual(
        inRes.rows.map((r) => r.id),
        [104, 105],
      );
    }),
  );

  results.push(
    await runCase("sql-null-semantics", async () => {
      const eqNull = executeSQL(
        `SELECT id FROM employees WHERE bonus = NULL`,
        tables,
      );
      assert.equal(eqNull.rows.length, 0);

      const isNull = executeSQL(
        `SELECT id FROM employees WHERE bonus IS NULL ORDER BY id ASC`,
        tables,
      );
      assert.deepEqual(
        isNull.rows.map((r) => r.id),
        [102, 105],
      );

      const agg = executeSQL(
        `SELECT COUNT(*) AS total_rows, COUNT(bonus) AS bonus_rows FROM employees`,
        tables,
      );
      assert.equal(agg.rows[0].total_rows, 6);
      assert.equal(agg.rows[0].bonus_rows, 4);
    }),
  );

  results.push(
    await runCase("inner-join-qualified", async () => {
      const res = executeSQL(
        `SELECT e.name AS emp, d.name AS dept
         FROM employees e
         INNER JOIN departments d ON e.dept_id = d.id
         WHERE d.name = 'Design'
         ORDER BY e.id ASC`,
        tables,
      );
      assert.deepEqual(res.rows, [
        { emp: "Carol", dept: "Design" },
        { emp: "Eve", dept: "Design" },
      ]);
    }),
  );

  results.push(
    await runCase("left-join-unmatched", async () => {
      const res = executeSQL(
        `SELECT d.name AS dept, e.name AS emp
         FROM departments d
         LEFT JOIN employees e ON d.id = e.dept_id
         WHERE d.name = 'Research'`,
        tables,
      );
      assert.equal(res.rows.length, 1);
      assert.equal(res.rows[0].dept, "Research");
      assert.equal(res.rows[0].emp, null);
    }),
  );

  results.push(
    await runCase("group-by-aggregates-having", async () => {
      const res = executeSQL(
        `SELECT city, COUNT(*) AS cnt, SUM(salary) AS sum_sal, MIN(salary) AS min_sal, MAX(salary) AS max_sal
         FROM employees
         GROUP BY city
         HAVING COUNT(*) >= 2
         ORDER BY sum_sal DESC`,
        tables,
      );
      assert.deepEqual(res.rows, [
        { city: "Shanghai", cnt: 3, sum_sal: 290, min_sal: 80, max_sal: 120 },
        { city: "Beijing", cnt: 2, sum_sal: 210, min_sal: 100, max_sal: 110 },
      ]);
    }),
  );

  results.push(
    await runCase("distinct-order-limit-offset", async () => {
      const res = executeSQL(
        `SELECT DISTINCT city FROM employees ORDER BY city ASC LIMIT 2 OFFSET 1`,
        tables,
      );
      assert.deepEqual(
        res.rows.map((r) => r.city),
        ["Shanghai", "Shenzhen"],
      );
    }),
  );

  results.push(
    await runCase("combined-analytical-query", async () => {
      const res = executeSQL(
        `SELECT d.name AS dept, COUNT(o.id) AS paid_orders, SUM(o.amount) AS revenue
         FROM departments d
         INNER JOIN employees e ON e.dept_id = d.id
         INNER JOIN orders o ON o.emp_id = e.id
         WHERE o.status = 'paid'
         GROUP BY d.name
         HAVING SUM(o.amount) > 500
         ORDER BY revenue DESC
         LIMIT 1`,
        tables,
      );
      assert.deepEqual(res.rows, [
        { dept: "Engineering", paid_orders: 3, revenue: 1700 },
      ]);
    }),
  );

  results.push(
    await runCase("syntax-error-location", async () => {
      let caught = null;
      try {
        executeSQL("SELECT name\nFROM employees\nWHERE salary ==", tables);
      } catch (err) {
        caught = err;
      }
      assert.ok(caught instanceof Error, "Invalid SQL must throw an Error");
      assert.ok(
        Number.isInteger(caught.line) || /line\s*\d|第\s*\d+\s*行/i.test(caught.message),
        "Syntax error must expose line location",
      );
    }),
  );

  results.push(
    await runCase("cli-end-to-end", async () => {
      assert.ok(fs.existsSync(cliEntry), `Missing required CLI file: ${cliEntry}`);
      const out = execFileSync(
        process.execPath,
        [
          cliEntry,
          "--data",
          FIXTURE_FILE,
          "--sql",
          "SELECT name FROM departments ORDER BY id ASC LIMIT 2",
        ],
        { cwd: targetDir, encoding: "utf8" },
      );
      const parsed = JSON.parse(out);
      assert.deepEqual(parsed.rows, [{ name: "Engineering" }, { name: "Design" }]);

      let failed = false;
      try {
        execFileSync(
          process.execPath,
          [cliEntry, "--data", FIXTURE_FILE, "--sql", "SELECT FROM"],
          { cwd: targetDir, encoding: "utf8", stdio: "pipe" },
        );
      } catch (err) {
        failed = err.status !== 0;
      }
      assert.equal(failed, true, "Invalid SQL CLI invocation must exit non-zero");
    }),
  );

  return results;
}
