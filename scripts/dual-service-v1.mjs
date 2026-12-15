import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

export async function until(predicate, ms = 6000) {
  const deadline = Date.now() + ms;
  do {
    if (await predicate()) return;
    await sleep(40);
  } while (Date.now() < deadline);
  throw Error("Condition not reached within " + ms + "ms");
}

async function endpoint(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}

export async function exercise(
  { suite, targetDir },
  tests,
  configure = async () => ({ args: [] }),
) {
  const results = [];
  for (const { id } of suite.cases) {
    const start = Date.now(),
      children = [],
      services = [];
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "backend-"));
    const workspace = path.join(tmp, "submission"),
      state = path.join(tmp, "state");
    async function serve(handler) {
      const server = http.createServer((req, res) =>
        Promise.resolve(handler(req, res)).catch(() => res.destroy()),
      );
      services.push(server);
      return endpoint(server);
    }
    async function stop(i) {
      const child = children[i];
      if (!child?.pid || child.exitCode !== null || child.signalCode !== null)
        return;
      const exited = once(child, "exit");
      child.kill("SIGKILL");
      await exited;
    }
    try {
      fs.mkdirSync(state);
      fs.cpSync(targetDir, workspace, {
        recursive: true,
        filter: (file) =>
          ![
            ".git",
            "report.html",
            "verification-report.json",
            "captures",
          ].includes(path.basename(file)),
      });
      const setup = await configure(serve);
      const urls = [];
      async function launch(i) {
        const probe = http.createServer();
        const url = await endpoint(probe);
        await new Promise((resolve) => probe.close(resolve));
        const child = spawn(
          process.execPath,
          [
            "server.mjs",
            "--port",
            new URL(url).port,
            "--data-dir",
            state,
            ...setup.args,
          ],
          {
            cwd: workspace,
            windowsHide: true,
            stdio: ["ignore", "ignore", "pipe"],
          },
        );
        children[i] = child;
        let tail = "";
        child.stderr.on("data", (chunk) => {
          tail = (tail + chunk).slice(-600);
        });
        await once(child, "spawn");
        await until(async () => {
          if (child.exitCode !== null || child.signalCode !== null)
            throw Error("Service exited: " + tail);
          try {
            const r = await fetch(url + "/health", {
              signal: AbortSignal.timeout(500),
            });
            return r.status === 200 && (await r.json()).ok === true;
          } catch {
            return false;
          }
        }, 5000);
        urls[i] = url;
      }
      await launch(0);
      await launch(1);
      await tests[id]({ ...setup, urls, stop, launch, until });
      results.push({ id, status: "passed", durationMs: Date.now() - start });
    } catch (error) {
      results.push({
        id,
        status:
          error.code === "ERR_ASSERTION" ||
          error.message.startsWith("Condition not reached")
            ? "failed"
            : "error",
        message: error.message.slice(0, 1400),
        durationMs: Date.now() - start,
      });
    } finally {
      await Promise.all(children.map((_, i) => stop(i)));
      for (const server of services) {
        server.close();
        server.closeAllConnections();
      }
      fs.rmSync(tmp, { force: true, recursive: true, maxRetries: 4 });
    }
  }
  return results;
}
