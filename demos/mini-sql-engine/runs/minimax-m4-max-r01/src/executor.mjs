import { SQLError } from "./errors.mjs";
import { parse, AGGREGATE_NAMES } from "./parser.mjs";

/**
 * 迷你 SQL 查询引擎：词法 → 语法 → 绑定 → 执行。
 *
 * 约定：
 * - SQL NULL 用 JavaScript 的 null 表示；比较与逻辑运算遵循三值逻辑。
 * - 内部行以 "限定名.列名" 为键，输出行按投影列名组织。
 */

/**
 * @param {string} sql
 * @param {Record<string, Array<Record<string, any>>>} tables
 * @returns {{ columns: string[], rows: Array<Record<string, any>> }}
 */
export function executeSQL(sql, tables) {
  if (typeof sql !== "string") throw new TypeError("sql must be a string");
  if (tables === null || typeof tables !== "object" || Array.isArray(tables)) {
    throw new TypeError("tables must be an object mapping table names to arrays of rows");
  }
  return execute(parse(sql), tables, sql);
}

/* ------------------------------------------------------------------ */
/* 通用辅助                                                             */
/* ------------------------------------------------------------------ */

function walk(node, visit) {
  if (!node || typeof node !== "object") return;
  visit(node);
  switch (node.type) {
    case "binary":
      walk(node.left, visit);
      walk(node.right, visit);
      break;
    case "unary":
    case "is":
      walk(node.arg, visit);
      break;
    case "in":
      walk(node.arg, visit);
      for (const element of node.list) walk(element, visit);
      break;
    case "like":
      walk(node.arg, visit);
      walk(node.pattern, visit);
      break;
    case "between":
      walk(node.arg, visit);
      walk(node.low, visit);
      walk(node.high, visit);
      break;
    case "func":
      for (const argument of node.args) walk(argument, visit);
      break;
    default:
      break;
  }
}

const isAggregate = (node) => node.type === "func" && AGGREGATE_NAMES.has(node.name);

function containsAggregate(node) {
  let found = false;
  walk(node, (current) => {
    if (isAggregate(current)) found = true;
  });
  return found;
}

function assertNoAggregate(node, clause) {
  walk(node, (current) => {
    if (isAggregate(current)) {
      throw new SQLError(
        `Aggregate function ${current.name}() is not allowed in ${clause}`,
        current.token.line,
        current.token.column,
      );
    }
  });
}

function assertNoNestedAggregate(node) {
  walk(node, (current) => {
    if (!isAggregate(current)) return;
    for (const argument of current.args) {
      walk(argument, (inner) => {
        if (isAggregate(inner)) {
          throw new SQLError("Aggregate functions cannot be nested", inner.token.line, inner.token.column);
        }
      });
    }
  });
}

/* ---------- 值语义 ---------- */

const stringify = (value) => (typeof value === "string" ? value : JSON.stringify(value));

/** 算术运算的数值转换：非数值字符串按 0 处理（与 MySQL / SQLite 一致），避免产生 NaN。 */
function toNumber(value) {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const number = Number(value);
    return Number.isNaN(number) ? 0 : number;
  }
  return 0;
}

/**
 * 值比较，返回 -1 / 0 / 1。
 * 同类型按本类型比较；数字与非数字字符串按字符串比较；数字与数值字符串按数值比较。
 */
function compareValues(a, b) {
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? 1 : -1;
  if (typeof a === "number" && typeof b === "string") {
    const number = Number(b);
    if (!Number.isNaN(number)) return a < number ? -1 : a > number ? 1 : 0;
    return String(a) < b ? -1 : String(a) > b ? 1 : 0;
  }
  if (typeof a === "string" && typeof b === "number") {
    const number = Number(a);
    if (!Number.isNaN(number)) return number < b ? -1 : number > b ? 1 : 0;
    return a < String(b) ? -1 : a > String(b) ? 1 : 0;
  }
  const left = stringify(a);
  const right = stringify(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareOperator(operator, a, b) {
  if (a === null || b === null) return null;
  const result = compareValues(a, b);
  switch (operator) {
    case "=":
      return result === 0;
    case "!=":
      return result !== 0;
    case "<":
      return result < 0;
    case "<=":
      return result <= 0;
    case ">":
      return result > 0;
    default:
      return result >= 0;
  }
}

function applyBinary(operator, a, b) {
  if (operator === "||") return a === null || b === null ? null : stringify(a) + stringify(b);
  if (a === null || b === null) return null;
  switch (operator) {
    case "+":
      return toNumber(a) + toNumber(b);
    case "-":
      return toNumber(a) - toNumber(b);
    case "*":
      return toNumber(a) * toNumber(b);
    case "/": {
      const divisor = toNumber(b);
      return divisor === 0 ? null : toNumber(a) / divisor;
    }
    case "%": {
      const divisor = toNumber(b);
      return divisor === 0 ? null : toNumber(a) % divisor;
    }
    default:
      return compareOperator(operator, a, b);
  }
}

/* 三值逻辑 */
const sqlNot = (value) => (value === null ? null : !value);
function sqlAnd(a, b) {
  if (a === false || b === false) return false;
  if (a === true && b === true) return true;
  return null;
}
function sqlOr(a, b) {
  if (a === true || b === true) return true;
  if (a === false && b === false) return false;
  return null;
}

/** WHERE / HAVING / ON 只保留结果为真的行。 */
const isTrue = (value) => value === true || (typeof value === "number" && value !== 0);

/** GROUP BY / DISTINCT 用的严格类型键：1 与 "1" 属于不同分组。 */
const groupKey = (value) => (value === null ? "N" : `${typeof value}:${String(value)}`);

/**
 * 等值连接哈希键。它必须不比 "=" 的等价关系更细：
 * 数字与数值字符串归一到同一键，其余按字符串形式，保证哈希连接与嵌套循环结果一致。
 */
function joinKeyPart(value) {
  if (typeof value === "number") return `n:${value}`;
  if (typeof value === "string" && Number.isFinite(Number(value))) return `n:${Number(value)}`;
  return `s:${stringify(value)}`;
}

function likeToRegExp(pattern) {
  let source = "^";
  for (const character of pattern) {
    if (character === "%") source += "[\\s\\S]*";
    else if (character === "_") source += "[\\s\\S]";
    else source += character.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${source}$`);
}

/* ------------------------------------------------------------------ */
/* 作用域与列绑定                                                       */
/* ------------------------------------------------------------------ */

function findTableName(tables, name) {
  if (Object.prototype.hasOwnProperty.call(tables, name)) return name;
  const lower = name.toLowerCase();
  return Object.keys(tables).find((key) => key.toLowerCase() === lower);
}

function buildScope(from, tables) {
  const scope = [];
  if (!from) return scope;

  const add = (reference) => {
    const { token } = reference;
    const tableName = findTableName(tables, reference.name);
    if (tableName === undefined) {
      throw new SQLError(`Unknown table '${reference.name}'`, token.line, token.column);
    }
    const rows = tables[tableName];
    if (!Array.isArray(rows)) {
      throw new SQLError(`Table '${tableName}' must be an array of rows`, token.line, token.column);
    }

    const schema = new Map(); // 小写列名 → 实际列名
    const order = [];
    for (const row of rows) {
      if (row === null || typeof row !== "object" || Array.isArray(row)) {
        throw new SQLError(`Table '${tableName}' must contain only row objects`, token.line, token.column);
      }
      for (const key of Object.keys(row)) {
        const lower = key.toLowerCase();
        if (!schema.has(lower)) {
          schema.set(lower, key);
          order.push(key);
        }
      }
    }

    const qualifier = reference.alias || reference.name;
    if (scope.some((entry) => entry.qualifier.toLowerCase() === qualifier.toLowerCase())) {
      throw new SQLError(`Duplicate table name or alias '${qualifier}'`, token.line, token.column);
    }
    // 零行表无法从数据推断列结构：其中引用的任何列都按 NULL 处理。
    scope.push({ qualifier, tableName, rows, schema, order, unknownSchema: rows.length === 0 });
  };

  add(from.base);
  for (const join of from.joins) add(join.table);
  return scope;
}

function resolveColumn(node, scope) {
  const name = node.name.toLowerCase();
  if (node.qualifier !== null) {
    const entry = scope.find((candidate) => candidate.qualifier.toLowerCase() === node.qualifier.toLowerCase());
    if (!entry) {
      throw new SQLError(`Unknown table or alias '${node.qualifier}'`, node.token.line, node.token.column);
    }
    if (entry.unknownSchema) {
      node.actual = node.name;
      return `${entry.qualifier}.${node.name}`;
    }
    const column = entry.schema.get(name);
    if (column === undefined) {
      throw new SQLError(`Unknown column '${node.qualifier}.${node.name}'`, node.token.line, node.token.column);
    }
    node.actual = column;
    return `${entry.qualifier}.${column}`;
  }

  const matches = scope.filter((entry) => entry.schema.has(name));
  if (matches.length === 0) {
    const unknown = scope.filter((entry) => entry.unknownSchema);
    if (unknown.length === 1) {
      node.actual = node.name;
      return `${unknown[0].qualifier}.${node.name}`;
    }
    throw new SQLError(`Unknown column '${node.name}'`, node.token.line, node.token.column);
  }
  if (matches.length > 1) {
    const owners = matches.map((entry) => `'${entry.qualifier}'`).join(", ");
    throw new SQLError(`Ambiguous column '${node.name}' (present in ${owners})`, node.token.line, node.token.column);
  }
  const column = matches[0].schema.get(name);
  node.actual = column;
  return `${matches[0].qualifier}.${column}`;
}

/**
 * 绑定表达式中的列引用。aliasIndex 非空时（ORDER BY / GROUP BY），
 * 未限定列名优先匹配 SELECT 别名。
 */
function bindColumns(node, scope, aliasIndex = null) {
  walk(node, (current) => {
    if (current.type !== "column" || current.key !== undefined || current.aliasOutput !== undefined) return;
    if (aliasIndex && current.qualifier === null) {
      const index = aliasIndex.get(current.name.toLowerCase());
      if (index !== undefined) {
        current.aliasOutput = index;
        return;
      }
    }
    current.key = resolveColumn(current, scope);
  });
}

/* ------------------------------------------------------------------ */
/* 执行                                                                 */
/* ------------------------------------------------------------------ */

function execute(ast, tables, sql) {
  const scope = buildScope(ast.from, tables);

  /* ---------- 投影列 ---------- */

  // 先绑定 SELECT 列表中的列引用，输出列名需要用到解析出的实际列名。
  for (const item of ast.select.items) {
    if (!item.expr) continue;
    bindColumns(item.expr, scope);
    assertNoNestedAggregate(item.expr);
  }

  const outputs = [];
  const pushColumn = (entry, column, qualified) => {
    const key = `${entry.qualifier}.${column}`;
    outputs.push({ name: qualified ? key : column, alias: null, eval: (ctx) => ctx.row[key] ?? null });
  };

  for (const item of ast.select.items) {
    if (item.star) {
      if (item.qualifier) {
        const entry = scope.find((candidate) => candidate.qualifier.toLowerCase() === item.qualifier.toLowerCase());
        if (!entry) {
          throw new SQLError(`Unknown table or alias '${item.qualifier}'`, item.token.line, item.token.column);
        }
        for (const column of entry.order) pushColumn(entry, column, true);
      } else {
        if (scope.length === 0) {
          throw new SQLError("SELECT * requires a FROM clause", item.token.line, item.token.column);
        }
        if (scope.length === 1) {
          for (const column of scope[0].order) pushColumn(scope[0], column, false);
        } else {
          for (const entry of scope) for (const column of entry.order) pushColumn(entry, column, true);
        }
      }
      continue;
    }
    const expr = item.expr;
    let name = item.alias;
    if (!name) {
      name = expr.type === "column" ? expr.actual : sql.slice(expr.span[0], expr.span[1]).replace(/\s+/g, " ").trim();
    }
    outputs.push({ name, alias: item.alias, eval: (ctx) => evalNode(expr, ctx) });
  }

  const aliasIndex = new Map();
  outputs.forEach((output, index) => {
    if (output.alias) aliasIndex.set(output.alias.toLowerCase(), index);
  });

  /* ---------- 绑定与语义校验（与数据量无关，错误尽早抛出） ---------- */

  for (const join of ast.from?.joins ?? []) {
    if (!join.on) continue;
    bindColumns(join.on, scope);
    assertNoAggregate(join.on, "JOIN ... ON");
  }
  if (ast.where) {
    bindColumns(ast.where, scope);
    assertNoAggregate(ast.where, "WHERE");
  }
  const bindOrdered = (expr, clause) => {
    if (expr.type === "literal" && typeof expr.value === "number" && Number.isInteger(expr.value)) {
      if (expr.value < 1 || expr.value > outputs.length) {
        throw new SQLError(
          `${clause} position ${expr.value} is out of range (1-${outputs.length})`,
          expr.token.line,
          expr.token.column,
        );
      }
      expr.positionOutput = expr.value - 1;
      return;
    }
    bindColumns(expr, scope, aliasIndex);
    assertNoNestedAggregate(expr);
    if (clause === "GROUP BY") assertNoAggregate(expr, clause);
  };
  for (const expr of ast.groupBy) bindOrdered(expr, "GROUP BY");
  if (ast.having) {
    bindColumns(ast.having, scope);
    assertNoNestedAggregate(ast.having);
  }
  for (const item of ast.orderBy) bindOrdered(item.expr, "ORDER BY");

  /* ---------- 表达式求值 ---------- */

  function evalNode(node, ctx) {
    switch (node.type) {
      case "literal":
        return node.positionOutput === undefined ? node.value : outputs[node.positionOutput].eval(ctx);
      case "column":
        return node.aliasOutput === undefined ? (ctx.row[node.key] ?? null) : outputs[node.aliasOutput].eval(ctx);
      case "func":
        return AGGREGATE_NAMES.has(node.name)
          ? aggregate(node, ctx.group ? ctx.group.rows : [])
          : scalar(node, ctx);
      case "unary": {
        const value = evalNode(node.arg, ctx);
        if (node.op === "NOT") return sqlNot(value);
        if (value === null) return null;
        return node.op === "-" ? -toNumber(value) : toNumber(value);
      }
      case "binary": {
        if (node.op === "AND") return sqlAnd(evalNode(node.left, ctx), evalNode(node.right, ctx));
        if (node.op === "OR") return sqlOr(evalNode(node.left, ctx), evalNode(node.right, ctx));
        return applyBinary(node.op, evalNode(node.left, ctx), evalNode(node.right, ctx));
      }
      case "is": {
        const value = evalNode(node.arg, ctx);
        const result = node.value === null ? value === null : value === node.value;
        return node.negated ? !result : result;
      }
      case "in": {
        const value = evalNode(node.arg, ctx);
        if (value === null) return null;
        let hasNull = false;
        for (const element of node.list) {
          const candidate = evalNode(element, ctx);
          if (candidate === null) {
            hasNull = true;
            continue;
          }
          if (compareValues(value, candidate) === 0) return !node.negated;
        }
        return hasNull ? null : node.negated;
      }
      case "like": {
        const value = evalNode(node.arg, ctx);
        const pattern = evalNode(node.pattern, ctx);
        if (value === null || pattern === null) return null;
        if (!node.regexp) node.regexp = likeToRegExp(stringify(pattern));
        const result = node.regexp.test(stringify(value));
        return node.negated ? !result : result;
      }
      case "between": {
        const value = evalNode(node.arg, ctx);
        const low = evalNode(node.low, ctx);
        const high = evalNode(node.high, ctx);
        const result = sqlAnd(compareOperator(">=", value, low), compareOperator("<=", value, high));
        return node.negated ? sqlNot(result) : result;
      }
      default:
        throw new Error(`Internal error: unsupported expression node '${node.type}'`);
    }
  }

  function aggregate(node, rows) {
    if (node.name === "COUNT" && node.star) return rows.length;
    const argument = node.args[0];
    let values = [];
    for (const row of rows) {
      const value = evalNode(argument, { row });
      if (value !== null) values.push(value);
    }
    if (node.distinct) {
      const seen = new Set();
      values = values.filter((value) => {
        const key = groupKey(value);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    switch (node.name) {
      case "COUNT":
        return values.length;
      case "SUM":
        return values.length ? values.reduce((sum, value) => sum + toNumber(value), 0) : null;
      case "AVG":
        return values.length ? values.reduce((sum, value) => sum + toNumber(value), 0) / values.length : null;
      case "MIN":
        return values.reduce((best, value) => (best === null || compareValues(value, best) < 0 ? value : best), null);
      case "MAX":
        return values.reduce((best, value) => (best === null || compareValues(value, best) > 0 ? value : best), null);
      default:
        throw new Error(`Internal error: unsupported aggregate '${node.name}'`);
    }
  }

  function scalar(node, ctx) {
    const values = node.args.map((argument) => evalNode(argument, ctx));
    switch (node.name) {
      case "COALESCE":
      case "IFNULL":
        return values.find((value) => value !== null) ?? null;
      case "ABS":
        return values[0] === null ? null : Math.abs(toNumber(values[0]));
      case "ROUND": {
        if (values[0] === null) return null;
        const digits = values[1] === null || values[1] === undefined ? 0 : toNumber(values[1]);
        const factor = 10 ** digits;
        return Math.round(toNumber(values[0]) * factor) / factor;
      }
      case "UPPER":
        return values[0] === null ? null : stringify(values[0]).toUpperCase();
      case "LOWER":
        return values[0] === null ? null : stringify(values[0]).toLowerCase();
      case "LENGTH":
        return values[0] === null ? null : stringify(values[0]).length;
      default:
        throw new Error(`Internal error: unsupported function '${node.name}'`);
    }
  }

  /* ---------- FROM 与连接 ---------- */

  const qualify = (row, entry) => {
    const qualified = {};
    for (const column of entry.order) qualified[`${entry.qualifier}.${column}`] = row[column] ?? null;
    return qualified;
  };
  const nullRow = (entry) => Object.fromEntries(entry.order.map((column) => [`${entry.qualifier}.${column}`, null]));

  let rows;
  if (!ast.from) {
    rows = [{}];
  } else {
    rows = scope[0].rows.map((row) => qualify(row, scope[0]));
    const leftQualifiers = new Set([scope[0].qualifier.toLowerCase()]);
    const leftColumns = scope[0].order.map((column) => `${scope[0].qualifier}.${column}`);

    for (let index = 0; index < ast.from.joins.length; index++) {
      const join = ast.from.joins[index];
      const right = scope[index + 1];
      const rightQualifier = right.qualifier.toLowerCase();
      const rightRows = right.rows.map((row) => qualify(row, right));
      const nullRight = nullRow(right);
      const nullLeft = Object.fromEntries(leftColumns.map((key) => [key, null]));
      const next = [];
      const matches = (left, rightRow) => {
        if (!join.on) return true;
        return isTrue(evalNode(join.on, { row: { ...left, ...rightRow } }));
      };

      const plan = join.on ? equiJoinPlan(join.on, leftQualifiers, rightQualifier) : null;
      if (plan && (join.type === "INNER" || join.type === "LEFT")) {
        // 等值连接：对右表建哈希表，把 O(n·m) 降到 O(n+m)。候选行仍用完整 ON 条件复核。
        const buckets = new Map();
        for (const rightRow of rightRows) {
          const key = hashKey(rightRow, plan.right);
          if (key === null) continue;
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key).push(rightRow);
        }
        for (const left of rows) {
          const key = hashKey(left, plan.left);
          const candidates = key === null ? [] : (buckets.get(key) ?? []);
          let matched = false;
          for (const rightRow of candidates) {
            if (matches(left, rightRow)) {
              next.push({ ...left, ...rightRow });
              matched = true;
            }
          }
          if (!matched && join.type === "LEFT") next.push({ ...left, ...nullRight });
        }
      } else if (join.type === "INNER" || join.type === "CROSS") {
        for (const left of rows) {
          for (const rightRow of rightRows) {
            if (matches(left, rightRow)) next.push({ ...left, ...rightRow });
          }
        }
      } else if (join.type === "LEFT") {
        for (const left of rows) {
          let matched = false;
          for (const rightRow of rightRows) {
            if (matches(left, rightRow)) {
              next.push({ ...left, ...rightRow });
              matched = true;
            }
          }
          if (!matched) next.push({ ...left, ...nullRight });
        }
      } else if (join.type === "RIGHT") {
        for (const rightRow of rightRows) {
          let matched = false;
          for (const left of rows) {
            if (matches(left, rightRow)) {
              next.push({ ...left, ...rightRow });
              matched = true;
            }
          }
          if (!matched) next.push({ ...nullLeft, ...rightRow });
        }
      } else {
        // FULL OUTER JOIN
        const usedLeft = new Set();
        for (const rightRow of rightRows) {
          let matched = false;
          for (let leftIndex = 0; leftIndex < rows.length; leftIndex++) {
            if (matches(rows[leftIndex], rightRow)) {
              next.push({ ...rows[leftIndex], ...rightRow });
              matched = true;
              usedLeft.add(leftIndex);
            }
          }
          if (!matched) next.push({ ...nullLeft, ...rightRow });
        }
        rows.forEach((left, leftIndex) => {
          if (!usedLeft.has(leftIndex)) next.push({ ...left, ...nullRight });
        });
      }

      rows = next;
      leftQualifiers.add(rightQualifier);
      leftColumns.push(...right.order.map((column) => `${right.qualifier}.${column}`));
    }
  }

  function hashKey(row, expressions) {
    const parts = [];
    for (const expression of expressions) {
      const value = evalNode(expression, { row });
      if (value === null) return null; // NULL = NULL 永远不成立
      parts.push(joinKeyPart(value));
    }
    return parts.join("\u0001");
  }

  /* ---------- WHERE ---------- */

  if (ast.where) rows = rows.filter((row) => isTrue(evalNode(ast.where, { row })));

  /* ---------- 分组 / 聚合 / 投影 ---------- */

  const aggregateMode =
    ast.groupBy.length > 0 ||
    ast.select.items.some((item) => item.expr && containsAggregate(item.expr)) ||
    Boolean(ast.having && containsAggregate(ast.having)) ||
    ast.orderBy.some((item) => containsAggregate(item.expr));

  const records = []; // { values: any[], keys: any[] }

  if (aggregateMode) {
    const groups = [];
    if (ast.groupBy.length) {
      const byKey = new Map();
      for (const row of rows) {
        const key = ast.groupBy.map((expr) => groupKey(evalNode(expr, { row }))).join("\u0001");
        let group = byKey.get(key);
        if (!group) {
          group = { rows: [] };
          byKey.set(key, group);
          groups.push(group);
        }
        group.rows.push(row);
      }
    } else {
      // 无 GROUP BY 的整表聚合：即使零行也输出一行（COUNT(*) = 0）。
      groups.push({ rows });
    }

    for (const group of groups) {
      const ctx = { row: group.rows[0] ?? {}, group };
      if (ast.having && !isTrue(evalNode(ast.having, ctx))) continue;
      records.push({
        values: outputs.map((output) => output.eval(ctx)),
        keys: ast.orderBy.map((item) => evalNode(item.expr, ctx)),
      });
    }
  } else {
    for (const row of rows) {
      const ctx = { row };
      if (ast.having && !isTrue(evalNode(ast.having, ctx))) continue;
      records.push({
        values: outputs.map((output) => output.eval(ctx)),
        keys: ast.orderBy.map((item) => evalNode(item.expr, ctx)),
      });
    }
  }

  /* ---------- DISTINCT ---------- */

  let result = records;
  if (ast.select.distinct) {
    const seen = new Set();
    result = records.filter((record) => {
      const key = record.values.map(groupKey).join("\u0001");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /* ---------- ORDER BY ---------- */

  if (ast.orderBy.length) {
    const order = ast.orderBy.map((item) => ({
      descending: item.descending,
      nullsFirst: item.nullsFirst === null ? !item.descending : item.nullsFirst,
    }));
    result = result.slice().sort((a, b) => {
      for (let index = 0; index < order.length; index++) {
        const left = a.keys[index];
        const right = b.keys[index];
        let comparison;
        if (left === null && right === null) comparison = 0;
        else if (left === null) comparison = order[index].nullsFirst ? -1 : 1;
        else if (right === null) comparison = order[index].nullsFirst ? 1 : -1;
        else {
          comparison = compareValues(left, right);
          if (order[index].descending) comparison = -comparison;
        }
        if (comparison !== 0) return comparison;
      }
      return 0;
    });
  }

  /* ---------- LIMIT / OFFSET ---------- */

  const start = ast.offset ?? 0;
  const end = ast.limit === null ? undefined : start + ast.limit;
  result = result.slice(start, end);

  return {
    columns: outputs.map((output) => output.name),
    rows: result.map((record) => {
      const row = {};
      outputs.forEach((output, index) => {
        row[output.name] = record.values[index];
      });
      return row;
    }),
  };
}

/* ---------- 等值连接计划 ---------- */

function splitConjuncts(node, out) {
  if (node.type === "binary" && node.op === "AND") {
    splitConjuncts(node.left, out);
    splitConjuncts(node.right, out);
  } else {
    out.push(node);
  }
}

function sideOf(node, leftQualifiers, rightQualifier) {
  let side = "N";
  walk(node, (current) => {
    if (current.type !== "column") return;
    let currentSide;
    if (current.qualifier === null) currentSide = "B";
    else {
      const qualifier = current.qualifier.toLowerCase();
      currentSide = qualifier === rightQualifier ? "R" : leftQualifiers.has(qualifier) ? "L" : "B";
    }
    side = side === "N" ? currentSide : side === currentSide ? side : "B";
  });
  return side;
}

/**
 * 若 ON 条件可拆出 "左表达式 = 右表达式" 的等值对，则返回哈希连接计划；
 * 否则返回 null，由调用方退回嵌套循环。
 */
function equiJoinPlan(on, leftQualifiers, rightQualifier) {
  const conjuncts = [];
  splitConjuncts(on, conjuncts);
  const left = [];
  const right = [];
  for (const conjunct of conjuncts) {
    if (conjunct.type !== "binary" || conjunct.op !== "=") continue;
    const leftSide = sideOf(conjunct.left, leftQualifiers, rightQualifier);
    const rightSide = sideOf(conjunct.right, leftQualifiers, rightQualifier);
    if (leftSide === "L" && rightSide === "R") {
      left.push(conjunct.left);
      right.push(conjunct.right);
    } else if (leftSide === "R" && rightSide === "L") {
      left.push(conjunct.right);
      right.push(conjunct.left);
    }
  }
  return left.length ? { left, right } : null;
}
