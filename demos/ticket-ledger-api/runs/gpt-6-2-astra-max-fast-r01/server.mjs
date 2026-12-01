import http from "node:http";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { openLedger, RequestError } from "./ledger.mjs";

const { values } = parseArgs({
  options: { port: { type: "string" }, "data-dir": { type: "string" } },
});
const port = Number(values.port);
if (!/^\d+$/.test(values.port ?? "") || !Number.isInteger(port) || port > 65535 || !values["data-dir"]) {
  throw new Error("Usage: node server.mjs --port <0..65535> --data-dir <directory>");
}
mkdirSync(values["data-dir"], { recursive: true });
const ledger = openLedger(path.join(values["data-dir"], "tickets.sqlite"));

async function readBody(request, optional = false) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new RequestError(400, "JSON body is too large");
    chunks.push(chunk);
  }
  if (!size && optional) return {};
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch (err) {
    if (!(err instanceof SyntaxError)) throw err;
  }
  throw new RequestError(400, "expected a JSON object");
}

async function route(request) {
  let url, parts;
  try {
    url = new URL(request.url, "http://localhost");
    parts = url.pathname.slice(1).split("/").map(decodeURIComponent);
  } catch {
    throw new RequestError(400, "invalid request URL");
  }
  const [resource, id, action] = parts;
  const method = request.method;
  const key = request.headers["idempotency-key"];
  if (method === "GET" && parts.length === 1) {
    if (resource === "health") return [200, { ok: true }];
    if (resource === "ledger") return [200, ledger.listEntries(url.searchParams.get("eventId"))];
  }
  if (resource === "events") {
    if (method === "POST" && parts.length === 1) return [201, ledger.createEvent(await readBody(request))];
    if (method === "GET" && parts.length === 2) return [200, ledger.getEvent(id)];
  }
  if (resource === "holds" && method === "POST") {
    if (parts.length === 1) return [201, ledger.reserve(key, await readBody(request))];
    if (parts.length === 3 && ["confirm", "release"].includes(action)) {
      await readBody(request, true);
      return [200, ledger.transition(id, action, key)];
    }
  }
  throw new RequestError(404, "route not found");
}

const server = http.createServer(async (req, res) => {
  let status, body;
  try {
    [status, body] = await route(req);
  } catch (err) {
    status = err instanceof RequestError ? err.status : 500;
    if (status === 500) console.error(err);
    body = { error: status === 500 ? "internal server error" : err.message };
  }
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
});
server.listen(port, "127.0.0.1", () => console.log("READY http://127.0.0.1:" + server.address().port));
let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  server.close(() => ledger.close());
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
