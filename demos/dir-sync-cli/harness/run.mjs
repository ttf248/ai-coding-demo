import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function writeRel(root, rel, content) {
  const full = path.join(root, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function readRel(root, rel) {
  return fs.readFileSync(path.join(root, rel));
}

function runCli(cliEntry, args) {
  const res = spawnSync(process.execPath, [cliEntry, ...args], {
    cwd: path.dirname(cliEntry),
    encoding: "utf8",
    windowsHide: true,
    timeout: 10000,
  });
  let json = null;
  try {
    json = res.stdout?.trim() ? JSON.parse(res.stdout) : null;
  } catch {}
  return {
    status: res.status,
    stdout: res.stdout || "",
    stderr: res.stderr || "",
    json,
  };
}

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
  const cliEntry = path.join(targetDir, "cli.mjs");
  if (!fs.existsSync(cliEntry)) {
    return suite.cases.map((c) => ({
      id: c.id,
      status: "failed",
      durationMs: 0,
      message: `Missing required CLI entry file: ${cliEntry}`,
    }));
  }

  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "dir-sync-eval-"));
  const left = path.join(sandbox, "left");
  const right = path.join(sandbox, "right");
  const state = path.join(sandbox, "meta", "state.json");
  fs.mkdirSync(left, { recursive: true });
  fs.mkdirSync(right, { recursive: true });

  const results = [];
  try {
    results.push(
      await runCase("initial-bidirectional-sync", async () => {
        writeRel(left, "a.txt", "hello-left");
        writeRel(right, "nested/b.txt", "hello-right");
        const r = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--json",
        ]);
        assert.equal(r.status, 0, r.stderr || r.stdout);
        assert.equal(readRel(right, "a.txt").toString(), "hello-left");
        assert.equal(readRel(left, "nested/b.txt").toString(), "hello-right");
        assert.ok(fs.existsSync(state), "State manifest should be created");
      }),
    );

    results.push(
      await runCase("one-sided-create-and-modify", async () => {
        writeRel(left, "a.txt", "updated-left");
        writeRel(right, "c.txt", "created-right");
        const r = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--json",
        ]);
        assert.equal(r.status, 0, r.stderr || r.stdout);
        assert.equal(readRel(right, "a.txt").toString(), "updated-left");
        assert.equal(readRel(left, "c.txt").toString(), "created-right");
      }),
    );

    results.push(
      await runCase("three-way-delete-propagation", async () => {
        fs.unlinkSync(path.join(left, "c.txt"));
        const r = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--json",
        ]);
        assert.equal(r.status, 0, r.stderr || r.stdout);
        assert.equal(fs.existsSync(path.join(right, "c.txt")), false);
        assert.equal(fs.existsSync(path.join(left, "c.txt")), false);
      }),
    );

    results.push(
      await runCase("idempotent-rerun", async () => {
        const r = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--json",
        ]);
        assert.equal(r.status, 0, r.stderr || r.stdout);
        assert.ok(r.json, "Expected JSON output");
        assert.equal(r.json.stats?.copied ?? 0, 0);
        assert.equal(r.json.stats?.deleted ?? 0, 0);
        assert.equal(r.json.stats?.conflicts ?? 0, 0);
      }),
    );

    results.push(
      await runCase("dry-run-no-mutation", async () => {
        const stateBefore = fs.readFileSync(state, "utf8");
        writeRel(left, "dry.txt", "only-in-dry-run");
        const r = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--dry-run",
          "--json",
        ]);
        assert.equal(r.status, 0, r.stderr || r.stdout);
        assert.equal(fs.existsSync(path.join(right, "dry.txt")), false);
        assert.equal(fs.readFileSync(state, "utf8"), stateBefore);
        fs.unlinkSync(path.join(left, "dry.txt"));
      }),
    );

    results.push(
      await runCase("conflict-fail-exit-2", async () => {
        writeRel(left, "a.txt", "left-diverged");
        writeRel(right, "a.txt", "right-diverged");
        const r = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--conflict",
          "fail",
          "--json",
        ]);
        assert.equal(r.status, 2, `Expected exit code 2, got ${r.status}`);
        assert.equal(readRel(left, "a.txt").toString(), "left-diverged");
        assert.equal(readRel(right, "a.txt").toString(), "right-diverged");
      }),
    );

    results.push(
      await runCase("conflict-both-and-keep-left", async () => {
        const bothRes = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--conflict",
          "both",
          "--json",
        ]);
        assert.equal(bothRes.status, 0, bothRes.stderr || bothRes.stdout);
        const allLeftContents = fs
          .readdirSync(left)
          .filter((f) => f.startsWith("a"))
          .map((f) => fs.readFileSync(path.join(left, f), "utf8"));
        assert.ok(
          allLeftContents.includes("left-diverged") &&
            allLeftContents.includes("right-diverged"),
          `Expected both versions preserved under --conflict both; found: ${JSON.stringify(allLeftContents)}`,
        );

        writeRel(left, "nested/b.txt", "left-wins");
        writeRel(right, "nested/b.txt", "right-loses");
        const keepLeft = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--conflict",
          "keep-left",
          "--json",
        ]);
        assert.equal(keepLeft.status, 0, keepLeft.stderr || keepLeft.stdout);
        assert.equal(readRel(right, "nested/b.txt").toString(), "left-wins");
      }),
    );

    results.push(
      await runCase("ignore-patterns", async () => {
        writeRel(left, "skip.tmp", "temp-data");
        writeRel(left, "cache/item.bin", "ignored-dir");
        writeRel(left, "keep.txt", "kept");
        const r = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--ignore",
          "*.tmp",
          "--ignore",
          "cache",
          "--json",
        ]);
        assert.equal(r.status, 0, r.stderr || r.stdout);
        assert.equal(fs.existsSync(path.join(right, "skip.tmp")), false);
        assert.equal(fs.existsSync(path.join(right, "cache/item.bin")), false);
        assert.equal(readRel(right, "keep.txt").toString(), "kept");
      }),
    );

    results.push(
      await runCase("binary-unicode-and-cli-errors", async () => {
        const bin = crypto.randomBytes(65536);
        writeRel(left, "文档/数据-α.bin", bin);
        const ok = runCli(cliEntry, [
          "sync",
          "--left",
          left,
          "--right",
          right,
          "--state",
          state,
          "--json",
        ]);
        assert.equal(ok.status, 0, ok.stderr || ok.stdout);
        assert.equal(sha(readRel(right, "文档/数据-α.bin")), sha(bin));

        const bad = runCli(cliEntry, ["sync", "--left", path.join(sandbox, "missing")]);
        assert.equal(bad.status, 1, `Expected exit code 1 on invalid args, got ${bad.status}`);
      }),
    );
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
  return results;
}
