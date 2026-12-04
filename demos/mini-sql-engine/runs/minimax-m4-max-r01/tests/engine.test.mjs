import test from "node:test";
import assert from "node:assert/strict";
import { executeSQL, SQLError } from "../index.mjs";

const users = [
  { id: 1, name: "Alice", age: 30, city: "Shanghai", bonus: 100 },
  { id: 2, name: "Bob", age: 25, city: "Beijing", bonus: null },
  { id: 3, name: "Carol", age: 35, city: "Shanghai", bonus: 50 },
  { id: 4, name: "D'Ar'tagnan", age: 28, city: null, bonus: 0 },
];
const orders = [
  { id: 10, user_id: 1, amount: 120, status: "paid" },
  { id: 11, user_id: 1, amount: 80, status: "refund" },
  { id: 12, user_id: 3, amount: 200, status: "paid" },
  { id: 13, user_id: 9, amount: 5, status: "paid" },
];
const tables = { users, orders, empty: [] };

const run = (sql) => executeSQL(sql, tables);
const names = (sql) => run(sql).rows.map((row) => row.name);

test("投影：*、单列、表限定列、算术、别名、DISTINCT", () => {
  assert.deepEqual(run("SELECT * FROM users WHERE id = 1"), {
    columns: ["id", "name", "age", "city", "bonus"],
    rows: [users[0]],
  });
  assert.deepEqual(run("select name, age from users where id = 2").rows, [{ name: "Bob", age: 25 }]);
  assert.deepEqual(run("SELECT u.name FROM users u WHERE u.id = 3").rows, [{ name: "Carol" }]);
  assert.deepEqual(run("SELECT age * 2 + 1 AS next, (age - 5) * 2 AS x FROM users WHERE id = 1").rows, [
    { next: 61, x: 50 },
  ]);
  assert.deepEqual(run("SELECT DISTINCT city FROM users ORDER BY city").rows, [
    { city: null },
    { city: "Beijing" },
    { city: "Shanghai" },
  ]);
  assert.deepEqual(run("SELECT id, id FROM users WHERE id = 1"), { columns: ["id", "id"], rows: [{ id: 1 }] });
  assert.deepEqual(run("SELECT 1 + 1").rows, [{ "1 + 1": 2 }]);
  assert.deepEqual(run("SELECT age FROM users WHERE id = 1").columns, ["age"]);
  assert.deepEqual(run("SELECT age * 2 FROM users WHERE id = 1").columns, ["age * 2"]);
});

test("FROM：别名、INNER JOIN、LEFT JOIN 与连续多表连接", () => {
  const inner = run(
    "SELECT u.name, o.amount FROM users u INNER JOIN orders o ON u.id = o.user_id ORDER BY o.id",
  );
  assert.deepEqual(inner.rows, [
    { name: "Alice", amount: 120 },
    { name: "Alice", amount: 80 },
    { name: "Carol", amount: 200 },
  ]);

  const left = run("SELECT u.name, o.id FROM users u LEFT JOIN orders o ON u.id = o.user_id ORDER BY u.id, o.id");
  assert.deepEqual(left.rows, [
    { name: "Alice", id: 10 },
    { name: "Alice", id: 11 },
    { name: "Bob", id: null },
    { name: "Carol", id: 12 },
    { name: "D'Ar'tagnan", id: null },
  ]);

  const three = run(
    "SELECT u.name, o.id, e.id AS missing FROM users u JOIN orders o ON u.id = o.user_id LEFT JOIN empty e ON e.id = o.id ORDER BY o.id",
  );
  assert.deepEqual(three.rows, [
    { name: "Alice", id: 10, missing: null },
    { name: "Alice", id: 11, missing: null },
    { name: "Carol", id: 12, missing: null },
  ]);

  assert.deepEqual(run("SELECT * FROM users u JOIN orders o ON u.id = o.user_id WHERE o.id = 10").columns, [
    "u.id",
    "u.name",
    "u.age",
    "u.city",
    "u.bonus",
    "o.id",
    "o.user_id",
    "o.amount",
    "o.status",
  ]);
  assert.deepEqual(run("SELECT o.* FROM orders o WHERE o.id = 10").columns, ["o.id", "o.user_id", "o.amount", "o.status"]);
  assert.deepEqual(run("SELECT * FROM users AS u WHERE u.id = 1").columns, ["id", "name", "age", "city", "bonus"]);
});

test("WHERE：三值逻辑、NULL 谓词、IN、LIKE、字符串转义", () => {
  assert.deepEqual(names("SELECT name FROM users WHERE bonus = null"), []);
  assert.deepEqual(names("SELECT name FROM users WHERE bonus != null"), []);
  assert.deepEqual(names("SELECT name FROM users WHERE bonus IS NULL"), ["Bob"]);
  assert.deepEqual(names("SELECT name FROM users WHERE bonus IS NOT NULL ORDER BY id"), ["Alice", "Carol", "D'Ar'tagnan"]);
  assert.deepEqual(names("SELECT name FROM users WHERE NOT (age > 28) ORDER BY id"), ["Bob", "D'Ar'tagnan"]);
  assert.deepEqual(names("SELECT name FROM users WHERE age > 25 AND city = 'Shanghai'"), ["Alice", "Carol"]);
  assert.deepEqual(names("SELECT name FROM users WHERE age < 26 OR city = 'Shanghai' ORDER BY id"), [
    "Alice",
    "Bob",
    "Carol",
  ]);
  assert.deepEqual(names("SELECT name FROM users WHERE id IN (1, 3, 99) ORDER BY id"), ["Alice", "Carol"]);
  assert.deepEqual(names("SELECT name FROM users WHERE id NOT IN (1, 3) ORDER BY id"), ["Bob", "D'Ar'tagnan"]);
  // 列表中含 NULL：只要有一项相等即为真；全不相等时结果为未知，不匹配。
  assert.deepEqual(names("SELECT name FROM users WHERE city IN ('Shanghai', NULL)"), ["Alice", "Carol"]);
  assert.deepEqual(names("SELECT name FROM users WHERE city IN ('Beijing', NULL)"), ["Bob"]);
  assert.deepEqual(names("SELECT name FROM users WHERE city NOT IN ('Beijing', NULL)"), []);
  assert.deepEqual(names("SELECT name FROM users WHERE name LIKE 'A%'"), ["Alice"]);
  assert.deepEqual(names("SELECT name FROM users WHERE name LIKE '_o%'"), ["Bob"]);
  assert.deepEqual(names("SELECT name FROM users WHERE name LIKE '%''%'"), ["D'Ar'tagnan"]);
  assert.deepEqual(names("SELECT name FROM users WHERE name NOT LIKE '%o%' ORDER BY id"), ["Alice", "D'Ar'tagnan"]);
  assert.deepEqual(names("SELECT name FROM users WHERE city = 'Shang' || 'hai' ORDER BY id"), ["Alice", "Carol"]);
  assert.deepEqual(names("SELECT name FROM users WHERE age BETWEEN 25 AND 30 ORDER BY id"), [
    "Alice",
    "Bob",
    "D'Ar'tagnan",
  ]);
  assert.deepEqual(names("SELECT name FROM users WHERE (age + 5) / 2 > 16 ORDER BY id"), [
    "Alice",
    "Carol",
    "D'Ar'tagnan",
  ]);
  // city 为 NULL 的行不会因 <> 而匹配；其余城市不同的行正常命中。
  assert.deepEqual(names("SELECT name FROM users WHERE city <> 'Shanghai'"), ["Bob"]);
  assert.deepEqual(names("SELECT name FROM users WHERE id = 1; -- trailing comment"), ["Alice"]);
  assert.deepEqual(names("SELECT name FROM users /* block */ WHERE id = 1"), ["Alice"]);
});

test("GROUP BY 与聚合", () => {
  assert.deepEqual(run("SELECT COUNT(*) AS n, SUM(age) AS total, AVG(age) AS avg_age, MIN(age) AS lo, MAX(age) AS hi FROM users"), {
    columns: ["n", "total", "avg_age", "lo", "hi"],
    rows: [{ n: 4, total: 118, avg_age: 29.5, lo: 25, hi: 35 }],
  });
  assert.deepEqual(run("SELECT COUNT(bonus) AS n, COUNT(*) AS all_rows, SUM(bonus) AS total FROM users").rows, [
    { n: 3, all_rows: 4, total: 150 },
  ]);
  assert.deepEqual(run("SELECT COUNT(*) AS n, SUM(age) AS total FROM empty").rows, [{ n: 0, total: null }]);
  assert.deepEqual(run("SELECT city, COUNT(*) AS n FROM users GROUP BY city ORDER BY city").rows, [
    { city: null, n: 1 },
    { city: "Beijing", n: 1 },
    { city: "Shanghai", n: 2 },
  ]);
  assert.deepEqual(
    run("SELECT city, COUNT(*) AS n FROM users GROUP BY city HAVING COUNT(*) > 1 ORDER BY n DESC, city").rows,
    [{ city: "Shanghai", n: 2 }],
  );
  assert.deepEqual(run("SELECT u.city, COUNT(o.id) AS orders, SUM(o.amount) AS revenue FROM users u LEFT JOIN orders o ON u.id = o.user_id GROUP BY u.city ORDER BY u.city").rows, [
    { city: null, orders: 0, revenue: null },
    { city: "Beijing", orders: 0, revenue: null },
    { city: "Shanghai", orders: 3, revenue: 400 },
  ]);
  assert.deepEqual(run("SELECT COUNT(DISTINCT city) AS n FROM users").rows, [{ n: 2 }]);
  assert.deepEqual(run("SELECT status, AVG(amount) AS avg_amount FROM orders GROUP BY status ORDER BY status").rows, [
    { status: "paid", avg_amount: 108.33333333333333 },
    { status: "refund", avg_amount: 80 },
  ]);
  assert.deepEqual(run("SELECT city, age FROM users GROUP BY city ORDER BY city, age").rows, [
    { city: null, age: 28 },
    { city: "Beijing", age: 25 },
    { city: "Shanghai", age: 30 },
  ]);
  assert.deepEqual(run("SELECT COUNT(*) AS n FROM users WHERE age > 100").rows, [{ n: 0 }]);
  assert.deepEqual(run("SELECT city, COUNT(*) AS n FROM users WHERE age > 100 GROUP BY city").rows, []);
});

test("ORDER BY / LIMIT / OFFSET", () => {
  assert.deepEqual(names("SELECT name FROM users ORDER BY age DESC"), ["Carol", "Alice", "D'Ar'tagnan", "Bob"]);
  assert.deepEqual(names("SELECT name FROM users ORDER BY city, age DESC"), ["D'Ar'tagnan", "Bob", "Carol", "Alice"]);
  assert.deepEqual(names("SELECT name FROM users ORDER BY city ASC, age ASC"), ["D'Ar'tagnan", "Bob", "Alice", "Carol"]);
  assert.deepEqual(names("SELECT name, age FROM users ORDER BY 2 DESC"), ["Carol", "Alice", "D'Ar'tagnan", "Bob"]);
  assert.deepEqual(names("SELECT name, age * 2 AS double_age FROM users ORDER BY double_age DESC LIMIT 2"), ["Carol", "Alice"]);
  assert.deepEqual(names("SELECT name FROM users ORDER BY age LIMIT 2 OFFSET 1"), ["D'Ar'tagnan", "Alice"]);
  assert.deepEqual(names("SELECT name FROM users ORDER BY age LIMIT 1, 2"), ["D'Ar'tagnan", "Alice"]);
  assert.deepEqual(names("SELECT name FROM users ORDER BY age DESC LIMIT 0"), []);
  assert.deepEqual(names("SELECT name FROM users ORDER BY age DESC OFFSET 2"), ["D'Ar'tagnan", "Bob"]);
  assert.deepEqual(names("SELECT name FROM users ORDER BY name"), ["Alice", "Bob", "Carol", "D'Ar'tagnan"]);
  // DESC 时 NULL 排在最后；同值保持输入顺序（稳定排序）。
  assert.deepEqual(names("SELECT name FROM users ORDER BY city DESC"), ["Alice", "Carol", "Bob", "D'Ar'tagnan"]);
  assert.deepEqual(
    run("SELECT city, COUNT(*) AS n FROM users GROUP BY city ORDER BY n DESC, city LIMIT 1").rows.map((row) => row.city),
    ["Shanghai"],
  );
});

test("错误报告包含 1-based 行列号", () => {
  const expectError = (sql, line, column, pattern) => {
    assert.throws(
      () => run(sql),
      (error) => {
        assert.ok(error instanceof SQLError, `expected SQLError, got ${error}`);
        assert.equal(error.line, line, `line for: ${sql}`);
        assert.equal(error.column, column, `column for: ${sql}`);
        assert.match(error.message, pattern);
        return true;
      },
    );
  };
  expectError("SELECT nope FROM users", 1, 8, /Unknown column 'nope'/);
  expectError("SELECT * FROM missing", 1, 15, /Unknown table 'missing'/);
  expectError("SELECT name FROM users WHERE name = 'abc", 1, 37, /Unterminated string/);
  expectError("SELECT name\nFROM users\nWHERE name = 'abc", 3, 14, /Unterminated string/);
  expectError("SELECT name FROM users WHERE", 1, 29, /end of input/);
  expectError("SELECT FROM users", 1, 8, /Unexpected 'FROM'/);
  expectError("SELECT name FROM users WHERE id = = 1", 1, 35, /Unexpected '='/);
  expectError("SELECT u.nope FROM users u", 1, 10, /Unknown column 'u.nope'/);
  expectError("SELECT id FROM users u JOIN orders o ON u.id = o.user_id", 1, 8, /Ambiguous column 'id'/);
  expectError("SELECT name FROM users WHERE COUNT(*) > 1", 1, 30, /not allowed in WHERE/);
  expectError("SELECT name FROM users ORDER BY 9", 1, 33, /out of range/);
  expectError("SELECT name FROM users LIMIT -1", 1, 30, /non-negative integer/);
  // FROM users extra 是合法的表别名；别名之后再出现标识符才是错误。
  expectError("SELECT name FROM users extra stuff", 1, 30, /Unexpected 'stuff'/);
  expectError("SELECT * FROM users; SELECT * FROM orders", 1, 22, /Unexpected 'SELECT'/);
  expectError("", 1, 1, /end of input/);
  expectError("SELECT name FROM users WHERE id IN (SELECT id FROM orders)", 1, 37, /Subqueries/);
  expectError("SELECT name FROM users WHERE id = 1 @", 1, 37, /Unexpected character/);
});

test("零行表与空结果", () => {
  assert.deepEqual(run("SELECT * FROM empty"), { columns: [], rows: [] });
  assert.deepEqual(run("SELECT e.id, u.name FROM users u LEFT JOIN empty e ON e.id = u.id WHERE u.id = 1"), {
    columns: ["id", "name"],
    rows: [{ id: null, name: "Alice" }],
  });
  assert.deepEqual(run("SELECT SUM(age) AS total, COUNT(age) AS n, MIN(age) AS lo FROM empty").rows, [
    { total: null, n: 0, lo: null },
  ]);
  assert.deepEqual(run("SELECT name FROM users WHERE id = 999"), { columns: ["name"], rows: [] });
});

test("输入校验与结果对象原型", () => {
  assert.throws(() => executeSQL(1, tables), TypeError);
  assert.throws(() => executeSQL("SELECT 1", []), TypeError);
  assert.throws(() => executeSQL("SELECT * FROM users", { users: "nope" }), SQLError);
  const row = run("SELECT id FROM users WHERE id = 1").rows[0];
  assert.equal(Object.getPrototypeOf(row), Object.prototype);
  assert.equal(run("SELECT COUNT(*) AS n FROM users").rows[0].n, 4);
});

test("较大数据量：等值连接走哈希路径", () => {
  const big = Array.from({ length: 20000 }, (_, index) => ({ id: index, group: index % 7 }));
  const other = Array.from({ length: 20000 }, (_, index) => ({ id: index, value: index * 2 }));
  const started = Date.now();
  const result = executeSQL(
    "SELECT b.group, COUNT(*) AS n, SUM(o.value) AS total FROM big b JOIN other o ON b.id = o.id GROUP BY b.group ORDER BY b.group",
    { big, other },
  );
  assert.equal(result.rows.length, 7);
  assert.equal(result.rows.reduce((sum, row) => sum + row.n, 0), 20000);
  assert.ok(Date.now() - started < 5000, "join should finish quickly");
});
