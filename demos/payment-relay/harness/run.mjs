import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { randomUUID } from "node:crypto";

async function configure(serve) {
  const behavior = new Map(),
    log = [],
    books = { primary: new Map(), fallback: new Map() };
  async function processor(name) {
    return serve(async (req, res) => {
      if (req.method !== "POST" || req.url !== "/charges") {
        res.writeHead(404).end();
        return;
      }
      let text = "";
      for await (const c of req) text += c;
      const { id, amountCents } = JSON.parse(text);
      log.push({ name, id, amountCents });
      const send = (code, data) => {
        res.writeHead(code, { "content-type": "application/json" });
        res.end(JSON.stringify(data));
      };
      const book = books[name],
        mode = behavior.get(id);
      if (
        !book.has(id) &&
        (mode === "offline" || (mode === "fallback" && name === "primary"))
      )
        return send(503, { accepted: false });
      if (mode === "mismatch")
        return send(200, { id: "different", amountCents });
      if (!book.has(id)) book.set(id, amountCents);
      if (mode === "hang") return;
      if (mode === "lost") {
        behavior.delete(id);
        res.destroy();
        return;
      }
      send(200, { id, amountCents: book.get(id) });
    });
  }
  return {
    args: [
      "--primary",
      await processor("primary"),
      "--fallback",
      await processor("fallback"),
    ],
    behavior,
    log,
    books,
  };
}
async function call(url, route, body, status = 200) {
  const r = await fetch(url + route, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(2200),
  });
  assert.equal(
    r.status,
    status,
    route + " returned " + r.status + " instead of " + status,
  );
  if (status < 300) return r.json();
}
async function submit(url, id, amountCents = 1250) {
  assert.deepEqual(await call(url, "/payments", { id, amountCents }, 202), {
    id,
  });
}
const query = (url, id) => call(url, "/payments/" + id);
async function audit({ urls, until, books }, expected) {
  const totals = {
    primary: { count: 0, amountCents: 0 },
    fallback: { count: 0, amountCents: 0 },
    pending: 0,
  };
  await until(
    async () =>
      (await call(urls[0], "/summary")).pending === 0 &&
      (await query(urls[0], expected[0][0])).status === "settled",
  );
  for (const [id, amountCents, processor] of expected) {
    for (const url of urls)
      assert.deepEqual(await query(url, id), {
        id,
        amountCents,
        status: "settled",
        processor,
      });
    assert.equal(books[processor].get(id), amountCents);
    totals[processor].count++;
    totals[processor].amountCents += amountCents;
  }
  for (const name of ["primary", "fallback"])
    assert.equal(
      books[name].size,
      totals[name].count,
      "unexpected charge in " + name,
    );
  for (const url of urls) assert.deepEqual(await call(url, "/summary"), totals);
}
const tests = {
  async validation({ urls: [url], log }) {
    for (const body of [
      "{",
      {},
      null,
      { id: "bad id", amountCents: 5 },
      ...[0, -1, 1.4, 1e9 + 1, "1"].map((amountCents) => ({
        id: "check",
        amountCents,
      })),
    ])
      await call(url, "/payments", body, 400);
    await call(url, "/payments/absent", undefined, 404);
    assert.equal(log.length, 0);
  },
  async primary(ctx) {
    const id = randomUUID();
    await submit(ctx.urls[0], id, 1);
    await audit(ctx, [[id, 1, "primary"]]);
  },
  async conflict(ctx) {
    const id = randomUUID();
    await Promise.all(
      Array.from({ length: 16 }, (_, i) => submit(ctx.urls[i % 2], id)),
    );
    await call(ctx.urls[1], "/payments", { id, amountCents: 17 }, 409);
    await audit(ctx, [[id, 1250, "primary"]]);
  },
  async race(ctx) {
    const id = randomUUID();
    const replies = await Promise.all(
      ctx.urls.map((url, i) =>
        fetch(url + "/payments", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id, amountCents: i + 1 }),
          signal: AbortSignal.timeout(2500),
        }),
      ),
    );
    const codes = replies.map((r) => r.status);
    assert.deepEqual([...codes].sort(), [202, 409]);
    await audit(ctx, [[id, codes.indexOf(202) + 1, "primary"]]);
  },
  async fallback(ctx) {
    const id = randomUUID();
    ctx.behavior.set(id, "fallback");
    await submit(ctx.urls[0], id);
    await audit(ctx, [[id, 1250, "fallback"]]);
    assert.equal(ctx.log[0].name, "primary");
  },
  async lost(ctx) {
    const id = randomUUID();
    ctx.behavior.set(id, "lost");
    await submit(ctx.urls[1], id);
    await audit(ctx, [[id, 1250, "primary"]]);
    assert.ok(ctx.log.length >= 2);
    assert.ok(ctx.log.every((r) => r.name === "primary"));
  },
  async mismatch(ctx) {
    const id = randomUUID();
    ctx.behavior.set(id, "mismatch");
    await submit(ctx.urls[0], id);
    await ctx.until(() => ctx.log.length >= 2);
    assert.equal((await query(ctx.urls[1], id)).status, "pending");
    ctx.behavior.delete(id);
    await audit(ctx, [[id, 1250, "primary"]]);
    assert.ok(ctx.log.every((r) => r.name === "primary"));
  },
  async offline(ctx) {
    const id = randomUUID();
    ctx.behavior.set(id, "offline");
    await submit(ctx.urls[0], id);
    await ctx.until(() => ctx.log.some((r) => r.name === "fallback"));
    await sleep(500);
    assert.ok(ctx.log.length < 50, "busy retry loop");
    assert.equal((await call(ctx.urls[1], "/summary")).pending, 1);
    ctx.behavior.delete(id);
    await audit(ctx, [[id, 1250, "fallback"]]);
  },
  async isolation(ctx) {
    const id = randomUUID(),
      other = randomUUID();
    ctx.behavior.set(id, "hang");
    const start = Date.now();
    await submit(ctx.urls[0], id);
    assert.ok(Date.now() - start < 1000);
    await ctx.until(() => ctx.log.length > 0);
    await submit(ctx.urls[0], other);
    await ctx.until(
      async () => (await query(ctx.urls[1], other)).status === "settled",
    );
    assert.equal((await query(ctx.urls[1], id)).status, "pending");
    ctx.behavior.delete(id);
    await audit(ctx, [
      [id, 1250, "primary"],
      [other, 1250, "primary"],
    ]);
  },
  async crash(ctx) {
    const id = randomUUID();
    ctx.behavior.set(id, "hang");
    await submit(ctx.urls[0], id);
    await ctx.until(() => ctx.books.primary.has(id));
    await Promise.all([ctx.stop(0), ctx.stop(1)]);
    ctx.behavior.delete(id);
    await ctx.launch(1);
    await ctx.launch(0);
    await audit(ctx, [[id, 1250, "primary"]]);
    assert.ok(ctx.log.length >= 2);
  },
  async reconcile(ctx) {
    const expected = Array.from({ length: 14 }, (_, i) => [
      randomUUID(),
      1000000000 - i,
      i % 2 ? "primary" : "fallback",
    ]);
    for (const [id, , target] of expected) ctx.behavior.set(id, target);
    await Promise.all(
      expected.map(([id, amt], i) => submit(ctx.urls[i % 2], id, amt)),
    );
    await audit(ctx, expected);
  },
};
export function evaluate(options) {
  return options.support.exercise(options, tests, configure);
}
