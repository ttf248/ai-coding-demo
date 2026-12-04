// 查询执行器：绑定列引用 -> FROM/JOIN -> WHERE -> GROUP BY/HAVING -> 投影 -> ORDER BY -> DISTINCT -> LIMIT/OFFSET。
import { parse } from "./parser.mjs";
import { SqlError } from "./lexer.mjs";

const AGGREGATES = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);

// ------------------------------------------------------------ 值与三值逻辑

// 返回 -1/0/1；任一侧为 NULL 时返回 null（未知）。
function compareValues(a, b) {
  if (a === null || b === null) return null;
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? 1 : -1;
  // 类型不同：不相等；排序时数字排在字符串之前
  const rank = (v) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
  return rank(a) - rank(b);
}

function toNumber(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function likeToRegExp(pattern) {
  let source = "^";
  for (const ch of pattern) {
    if (ch === "%") source += "[\\s\\S]*";
    else if (ch === "_") source += "[\\s\\S]";
    else source += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`${source}$`, "i");
}

// 排序比较：NULL 视为最小值（ASC 时排在最前）。
function sortCompare(a, b) {
  if (a === null && b === null) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

// ------------------------------------------------------------ 表达式

function exprText(node) {
  switch (node.type) {
    case "literal":
      if (node.value === null) return "NULL";
      return typeof node.value === "string" ? `'${node.value}'` : String(node.value);
    case "column":
      return node.table ? `${node.table}.${node.name}` : node.name;
    case "binary":
    case "compare":
      return `${exprText(node.left)} ${node.op} ${exprText(node.right)}`;
    case "and":
    case "or":
      return `${exprText(node.left)} ${node.op} ${exprText(node.right)}`;
    case "not":
      return `NOT ${exprText(node.expr)}`;
    case "unary":
      return `-${exprText(node.expr)}`;
    case "isNull":
      return `${exprText(node.expr)} IS ${node.negated ? "NOT " : ""}NULL`;
    case "in":
      return `${exprText(node.expr)} IN (${node.list.map(exprText).join(", ")})`;
    case "like":
      return `${exprText(node.expr)} LIKE ${exprText(node.pattern)}`;
    case "call":
      return `${node.name}(${node.star ? "*" : node.args.map(exprText).join(", ")})`;
    default:
      return "?";
  }
}

function evaluate(node, row, group) {
  switch (node.type) {
    case "literal":
      return node.value;
    case "column":
      return row[node.key];
    case "not": {
      const v = evaluate(node.expr, row, group);
      return v === null ? null : !v;
    }
    case "and": {
      const l = evaluate(node.left, row, group);
      if (l === false) return false;
      const r = evaluate(node.right, row, group);
      if (r === false) return false;
      return l === null || r === null ? null : true;
    }
    case "or": {
      const l = evaluate(node.left, row, group);
      if (l === true) return true;
      const r = evaluate(node.right, row, group);
      if (r === true) return true;
      return l === null || r === null ? null : false;
    }
    case "compare": {
      const c = compareValues(evaluate(node.left, row, group), evaluate(node.right, row, group));
      if (c === null) return null;
      if (node.op === "=") return c === 0;
      if (node.op === "!=" || node.op === "<>") return c !== 0;
      if (node.op === "<") return c < 0;
      if (node.op === "<=") return c <= 0;
      if (node.op === ">") return c > 0;
      return c >= 0;
    }
    case "isNull": {
      const v = evaluate(node.expr, row, group);
      return node.negated ? v !== null : v === null;
    }
    case "in": {
      const v = evaluate(node.expr, row, group);
      let sawNull = v === null;
      for (const item of node.list) {
        const c = compareValues(v, evaluate(item, row, group));
        if (c === 0) return !node.negated;
        if (c === null) sawNull = true;
      }
      if (sawNull) return null;
      return node.negated;
    }
    case "like": {
      const v = evaluate(node.expr, row, group);
      const p = evaluate(node.pattern, row, group);
      if (v === null || p === null) return null;
      const matched = likeToRegExp(String(p)).test(String(v));
      return node.negated ? !matched : matched;
    }
    case "binary": {
      const l = toNumber(evaluate(node.left, row, group));
      const r = toNumber(evaluate(node.right, row, group));
      if (l === null || r === null) return null;
      if (node.op === "+") return l + r;
      if (node.op === "-") return l - r;
      if (node.op === "*") return l * r;
      return r === 0 ? null : l / r; // 除以零返回 NULL
    }
    case "unary": {
      const v = toNumber(evaluate(node.expr, row, group));
      return v === null ? null : -v;
    }
    case "call":
      return evaluateAggregate(node, group);
    default:
      throw new Error(`未知表达式节点 ${node.type}`);
  }
}

function evaluateAggregate(node, group) {
  const rows = group || [];
  if (node.name === "COUNT") {
    if (node.star) return rows.length;
    let n = 0;
    for (const r of rows) if (evaluate(node.args[0], r, null) !== null) n += 1;
    return n;
  }
  const values = [];
  for (const r of rows) {
    const v = evaluate(node.args[0], r, null);
    if (v !== null) values.push(v);
  }
  if (node.name === "SUM" || node.name === "AVG") {
    const nums = values.filter((v) => typeof v === "number" && Number.isFinite(v));
    if (nums.length === 0) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    return node.name === "SUM" ? sum : sum / nums.length;
  }
  if (values.length === 0) return null;
  let best = values[0];
  for (const v of values.slice(1)) {
    const c = sortCompare(v, best);
    if ((node.name === "MIN" && c < 0) || (node.name === "MAX" && c > 0)) best = v;
  }
  return best;
}

// ------------------------------------------------------------ 绑定

function bind(node, sources) {
  let hasAggregate = false;
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    switch (n.type) {
      case "column": {
        if (n.table) {
          const src = sources.find((s) => s.alias === n.table);
          if (!src) throw new SqlError(`未知的表或别名 "${n.table}"`, n.line, n.column);
          if (!src.columns.includes(n.name)) {
            throw new SqlError(`表 "${n.table}" 中不存在列 "${n.name}"`, n.line, n.column);
          }
          n.key = `${src.alias}.${n.name}`;
        } else {
          const matches = sources.filter((s) => s.columns.includes(n.name));
          if (matches.length === 0) throw new SqlError(`未知的列 "${n.name}"`, n.line, n.column);
          if (matches.length > 1) {
            throw new SqlError(`列名 "${n.name}" 不明确，请使用表限定名`, n.line, n.column);
          }
          n.key = `${matches[0].alias}.${n.name}`;
        }
        return;
      }
      case "call": {
        if (!AGGREGATES.has(n.name)) {
          throw new SqlError(`不支持的函数 "${n.name}"`, n.line, n.column);
        }
        if (n.star && n.name !== "COUNT") {
          throw new SqlError(`${n.name}(*) 不合法，仅 COUNT(*) 支持 *`, n.line, n.column);
        }
        if (!n.star && n.args.length !== 1) {
          throw new SqlError(`${n.name} 需要恰好 1 个参数`, n.line, n.column);
        }
        hasAggregate = true;
        n.args.forEach(walk);
        return;
      }
      case "and":
      case "or":
      case "binary":
      case "compare":
        walk(n.left);
        walk(n.right);
        return;
      case "not":
      case "unary":
      case "isNull":
        walk(n.expr);
        return;
      case "in":
        walk(n.expr);
        n.list.forEach(walk);
        return;
      case "like":
        walk(n.expr);
        walk(n.pattern);
        return;
      default:
        return; // literal 等叶子
    }
  };
  walk(node);
  return hasAggregate;
}

// ------------------------------------------------------------ 执行

export function executeSQL(sql, tables) {
  if (typeof sql !== "string") throw new TypeError("sql 必须是字符串");
  if (!tables || typeof tables !== "object") throw new TypeError("tables 必须是键值对象");
  const ast = parse(sql);

  // 1. 解析数据源
  const sources = [];
  const addSource = (ref) => {
    if (!Object.hasOwn(tables, ref.table) || !Array.isArray(tables[ref.table])) {
      throw new SqlError(`未知的表 "${ref.table}"`, ref.line, ref.column);
    }
    const data = tables[ref.table];
    const columns = [];
    const seen = new Set();
    for (const row of data) {
      if (row && typeof row === "object") {
        for (const key of Object.keys(row)) {
          if (!seen.has(key)) {
            seen.add(key);
            columns.push(key);
          }
        }
      }
    }
    const alias = ref.alias || ref.table;
    if (sources.some((s) => s.alias === alias)) {
      throw new SqlError(`表别名 "${alias}" 重复`, ref.line, ref.column);
    }
    sources.push({ alias, table: ref.table, columns, rows: data });
  };
  addSource(ast.from);
  for (const join of ast.joins) addSource(join);

  // 2. 绑定所有表达式中的列引用（即使没有数据行也会报告未知列）
  let hasAggregate = false;
  const bindExpr = (node) => {
    if (bind(node, sources)) hasAggregate = true;
  };
  for (const item of ast.items) if (!item.star) bindExpr(item.expr);
  if (ast.where) bindExpr(ast.where);
  for (const join of ast.joins) if (join.on) bindExpr(join.on);
  for (const expr of ast.groupBy) bindExpr(expr);
  if (ast.having) bindExpr(ast.having);
  // ORDER BY 可以引用 SELECT 别名；这类引用在投影之后再求值，不参与列绑定。
  const selectAliases = new Set(
    ast.items.filter((item) => !item.star && item.alias).map((item) => item.alias),
  );
  for (const order of ast.orderBy) {
    const e = order.expr;
    const isAliasRef = e.type === "column" && !e.table && selectAliases.has(e.name);
    if (!isAliasRef) bindExpr(e);
  }

  // 3. FROM / JOIN
  const materialize = (src, dataRow) => {
    const out = {};
    for (const col of src.columns) {
      const v = dataRow && typeof dataRow === "object" && Object.hasOwn(dataRow, col) ? dataRow[col] : null;
      out[`${src.alias}.${col}`] = v;
      out[col] = v;
    }
    return out;
  };
  const emptyRow = () => {
    const out = {};
    for (const src of sources) {
      for (const col of src.columns) {
        out[`${src.alias}.${col}`] = null;
        out[col] = null;
      }
    }
    return out;
  };

  let rows = sources[0].rows.map((r) => materialize(sources[0], r));
  ast.joins.forEach((join, index) => {
    const right = sources[index + 1];
    const next = [];
    for (const leftRow of rows) {
      let matched = false;
      for (const r of right.rows) {
        const combined = { ...leftRow, ...materialize(right, r) };
        if (join.on === null || evaluate(join.on, combined, null) === true) {
          next.push(combined);
          matched = true;
        }
      }
      if (!matched && join.type === "LEFT") next.push({ ...leftRow, ...materialize(right, null) });
    }
    rows = next;
  });

  // 4. WHERE：仅保留谓词为 true 的行（unknown 不匹配）
  if (ast.where) rows = rows.filter((row) => evaluate(ast.where, row, null) === true);

  // 5. 分组与聚合上下文
  const grouped = hasAggregate || ast.groupBy.length > 0;
  let contexts;
  if (ast.groupBy.length > 0) {
    const groups = new Map();
    for (const row of rows) {
      const key = JSON.stringify(ast.groupBy.map((expr) => evaluate(expr, row, null)));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    contexts = [...groups.values()].map((group) => ({ row: group[0], group }));
  } else if (hasAggregate) {
    contexts = [{ row: rows[0] || emptyRow(), group: rows }];
  } else {
    contexts = rows.map((row) => ({ row, group: null }));
  }

  // 6. HAVING
  if (ast.having) {
    contexts = contexts.filter((ctx) => evaluate(ast.having, ctx.row, ctx.group) === true);
  }

  // 7. 投影
  const columns = [];
  const used = new Set();
  const uniqueName = (name) => {
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
    let n = 2;
    while (used.has(`${name}_${n}`)) n += 1;
    const candidate = `${name}_${n}`;
    used.add(candidate);
    return candidate;
  };
  const projections = []; // { name, expr | star }
  for (const item of ast.items) {
    if (item.star) {
      const targets = item.table
        ? sources.filter((s) => s.alias === item.table)
        : sources;
      if (item.table && targets.length === 0) {
        throw new SqlError(`未知的表或别名 "${item.table}"`, ast.from.line, ast.from.column);
      }
      for (const src of targets) {
        for (const col of src.columns) {
          const name = uniqueName(col);
          columns.push(name);
          projections.push({ name, expr: { type: "column", table: src.alias, name: col, key: `${src.alias}.${col}` } });
        }
      }
    } else {
      const name = item.alias ?? (item.expr.type === "column" ? item.expr.name : exprText(item.expr));
      const finalName = item.alias ? name : uniqueName(name);
      used.add(finalName);
      columns.push(finalName);
      projections.push({ name: finalName, expr: item.expr });
    }
  }

  const outputNameIndex = new Map();
  columns.forEach((name, i) => {
    if (!outputNameIndex.has(name)) outputNameIndex.set(name, i);
  });

  let result = contexts.map((ctx) => {
    const out = {};
    const values = [];
    for (const p of projections) {
      const v = evaluate(p.expr, ctx.row, ctx.group);
      out[p.name] = v;
      values.push(v);
    }
    const sortKeys = ast.orderBy.map((order) => {
      const e = order.expr;
      if (e.type === "column" && !e.table && outputNameIndex.has(e.name)) {
        return values[outputNameIndex.get(e.name)];
      }
      return evaluate(e, ctx.row, ctx.group);
    });
    return { out, values, sortKeys };
  });

  // 8. ORDER BY（稳定排序；NULL 最小）
  if (ast.orderBy.length > 0) {
    result.sort((a, b) => {
      for (let i = 0; i < ast.orderBy.length; i += 1) {
        const c = sortCompare(a.sortKeys[i], b.sortKeys[i]);
        if (c !== 0) return ast.orderBy[i].desc ? -c : c;
      }
      return 0;
    });
  }

  // 9. DISTINCT
  if (ast.distinct) {
    const seen = new Set();
    result = result.filter((r) => {
      const key = JSON.stringify(r.values);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  // 10. LIMIT / OFFSET
  const start = ast.offset ?? 0;
  const end = ast.limit === null ? undefined : start + ast.limit;
  const finalRows = result.slice(start, end).map((r) => r.out);
  return { columns, rows: finalRows };
}
