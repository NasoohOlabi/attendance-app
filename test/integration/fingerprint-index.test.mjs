import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { indexPath, loadIndex, saveIndex } from "../../src/store.mjs";

test("a Windows reader briefly holding the fingerprint index allows the pending update to finish", {
  skip: process.platform !== "win32", timeout: 15_000,
}, async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "attendance-index-lock-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await saveIndex(dir, { students: {}, pending: null });

  const reader = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", [
    "$ErrorActionPreference = 'Stop'",
    "$file = [IO.File]::Open($env:ATTENDANCE_INDEX_TEST, 'Open', 'Read', 'Read')",
    "try { [Console]::WriteLine('locked'); Start-Sleep -Milliseconds 400 } finally { $file.Dispose() }",
  ].join("\n")], {
    windowsHide: true, stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, ATTENDANCE_INDEX_TEST: indexPath(dir) },
  });
  const exited = once(reader, "close");
  try {
    const first = await Promise.race([once(reader.stdout, "data"), exited]);
    assert.equal(String(first[0]).trim(), "locked");
    const pending = { capturedAt: "2026-10-01T09:00:00Z" };
    await saveIndex(dir, { students: {}, pending });
    assert.deepEqual((await loadIndex(dir)).pending, pending);
  } finally { await exited; }
});
