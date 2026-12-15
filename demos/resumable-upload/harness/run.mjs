import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import http from "node:http";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { Readable } from "node:stream";

const version = { "Tus-Resumable": "1.0.0" };
const mime = "application/offset+octet-stream";
async function request(base, path, method, status, headers = {}, body) {
  const res = await fetch(base + path, {
    method,
    headers: { ...version, ...headers },
    body,
    duplex: "half",
    signal: AbortSignal.timeout(4000),
    redirect: "error",
  });
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.equal(res.headers.get("tus-resumable"), "1.0.0");
  if (status !== null)
    assert.equal(
      res.status,
      status,
      method + " " + path + " returned " + res.status + " instead of " + status,
    );
  return { bytes, status: res.status, header: (k) => res.headers.get(k) };
}
async function create(base, n, partial = false) {
  const res = await request(base, "/files", "POST", 201, {
    "Upload-Length": String(n),
    ...(partial ? { "Upload-Concat": "partial" } : {}),
  });
  const loc = res.header("location");
  assert.match(loc, /^\/files\/[a-zA-Z0-9_-]+$/);
  return loc;
}
async function head(url, key, total, offset) {
  const r = await request(url, key, "HEAD", 200);
  assert.equal(r.header("upload-offset"), String(offset));
  assert.equal(r.header("upload-length"), String(total));
  assert.equal(r.header("cache-control"), "no-store");
}
async function patch(url, key, offset, body, status = 204, headers = {}) {
  const r = await request(
    url,
    key,
    "PATCH",
    status,
    { "Upload-Offset": String(offset), "Content-Type": mime, ...headers },
    body,
  );
  if (status === 204 && Buffer.isBuffer(body))
    assert.equal(r.header("upload-offset"), String(offset + body.length));
  return r;
}
async function content(url, key, data) {
  const r = await request(url, key, "GET", 200);
  assert.deepEqual(r.bytes, data);
}
const checksum = (data) => ({
  "Upload-Checksum":
    "sha256 " + createHash("sha256").update(data).digest("base64"),
});
async function slow(url, key) {
  const req = http.request(url + key, {
    method: "PATCH",
    headers: {
      ...version,
      "Content-Type": mime,
      "Upload-Offset": "2",
      "Content-Length": "6",
    },
    signal: AbortSignal.timeout(6000),
  });
  req.on("error", () => {});
  const socket = once(req, "socket");
  req.write("abc");
  await socket;
  await sleep(100);
  return req;
}
async function part(url, data) {
  const key = await create(url, data.length, true);
  await patch(url, key, 0, data);
  return key;
}
async function join(url, keys, status = 201) {
  const r = await request(url, "/files", "POST", status, {
    "Upload-Concat": "final;" + keys.join(" "),
  });
  return r.header("location");
}
const tests = {
  async contract({ urls: [a] }) {
    const r = await request(a, "/files", "POST", 412, {
      "Tus-Resumable": "0.1",
      "Upload-Length": "4",
    });
    assert.equal(r.header("tus-version"), "1.0.0");
    for (const length of ["1e3", "-1", "1.2", "+2", ""])
      await request(a, "/files", "POST", 400, { "Upload-Length": length });
    await request(a, "/files", "POST", 400);
    await request(a, "/files", "POST", 413, { "Upload-Length": "8388609" });
    await head(a, await create(a, 8388608), 8388608, 0);
  },
  async empty({ urls: [a, b] }) {
    const key = await create(a, 0);
    await patch(b, key, 0, Buffer.alloc(0));
    await head(a, key, 0, 0);
    await content(b, key, Buffer.alloc(0));
  },
  async binary({ urls: [a, b] }) {
    const buf = randomBytes(131073);
    const key = await create(a, buf.length);
    const r = await patch(
      b,
      key,
      0,
      Readable.from([buf.subarray(0, 2), buf.subarray(2, 777)]),
    );
    assert.equal(r.header("upload-offset"), "777");
    await head(a, key, buf.length, 777);
    await request(b, key, "GET", 409);
    await patch(a, key, 777, buf.subarray(777));
    await content(b, key, buf);
  },
  async offset({ urls: [a, b] }) {
    const key = await create(a, 4);
    await patch(a, key, 0, Buffer.from("ab"));
    await patch(a, key, "2.0", "c", 400);
    await patch(a, key, 2, "c", 415, { "Content-Type": "text/plain" });
    await patch(b, key, 2, "xyz", 413);
    const stale = await patch(a, key, 0, "hello", 409);
    assert.equal(stale.header("upload-offset"), "2");
    await head(b, key, 4, 2);
    await patch(b, key, 2, "cd");
    await content(a, key, Buffer.from("abcd"));
  },
  async checksum({ urls: [a, b] }) {
    const key = await create(a, 6);
    const data = randomBytes(4);
    await patch(a, key, 0, "ok");
    for (const val of ["md5 abc", "sha256 invalid"])
      await patch(a, key, 2, data, 400, { "Upload-Checksum": val });
    await patch(b, key, 2, data, 460, checksum("wrong"));
    await head(a, key, 6, 2);
    await patch(a, key, 2, data, 204, checksum(data));
    await content(b, key, Buffer.concat([Buffer.from("ok"), data]));
  },
  async race({ urls: [a, b] }) {
    const key = await create(a, 2048);
    const chunks = Array.from({ length: 12 }, () => randomBytes(2048));
    const results = await Promise.all(
      chunks.map((buf, i) => patch(i % 2 ? a : b, key, 0, buf, null)),
    );
    assert.equal(results.filter((r) => r.status === 204).length, 1);
    assert.equal(results.filter((r) => r.status === 409).length, 11);
    for (const r of results) assert.equal(r.header("upload-offset"), "2048");
    await content(a, key, chunks[results.findIndex((r) => r.status === 204)]);
  },
  async slow({ urls: [a, b] }) {
    const key = await create(a, 8);
    await patch(a, key, 0, "ab");
    const req = await slow(a, key);
    try {
      await create(b, 3);
      await head(a, key, 8, 2);
    } finally {
      req.destroy();
    }
    await sleep(80);
    await head(b, key, 8, 2);
    await patch(b, key, 2, "cdefgh");
    await content(a, key, Buffer.from("abcdefgh"));
  },
  async restart({ urls, stop, launch }) {
    const key = await create(urls[0], 8);
    await patch(urls[1], key, 0, "12");
    const req = await slow(urls[0], key);
    try {
      await stop(0);
      await stop(1);
    } finally {
      req.destroy();
    }
    await launch(0);
    await head(urls[0], key, 8, 2);
    await patch(urls[0], key, 2, "345678");
    await launch(1);
    await content(urls[1], key, Buffer.from("12345678"));
  },
  async concat({ urls: [a, b] }) {
    const x = await part(a, Buffer.from("ab")),
      y = await part(b, Buffer.from("XYZ"));
    const key = await join(a, [y, x, y]);
    await head(b, key, 8, 8);
    await request(a, y, "DELETE", 204);
    await patch(a, key, 8, "", 403);
    await content(b, key, Buffer.from("XYZabXYZ"));
  },
  async invalid({ urls: [a, b] }) {
    await join(b, [await create(a, 2, true)], 409);
    await join(a, [await create(b, 0)], 409);
    await join(b, ["/files/missing"], 404);
    await join(a, [], 400);
    const big = await part(b, Buffer.alloc(1024 * 1024, 1));
    await join(a, Array(9).fill(big), 413);
    await join(b, Array(33).fill(big), 400);
    await request(a, "/files", "POST", 400, {
      "Upload-Length": "3",
      "Upload-Concat": "final;" + big,
    });
  },
  async deletion({ urls, stop, launch }) {
    const key = await create(urls[0], 1);
    await request(urls[1], key, "DELETE", 204);
    await stop(0);
    await launch(0);
    for (const method of ["HEAD", "GET", "DELETE"])
      await request(urls[0], key, method, 404);
    await patch(urls[1], key, 0, "x", 404);
    assert.notEqual(await create(urls[1], 1), key);
  },
};
export function evaluate(options) {
  return options.support.exercise(options, tests);
}
