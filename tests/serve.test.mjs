// Checks scripts/serve.mjs handles normal files, malformed URL escapes, path traversal, and missing files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../scripts/serve.mjs";
import { isOwn } from "../scripts/lib/browser.mjs";

test("serve returns 200, 400 for bad percent-encoding, 403 for traversal, and 404 when missing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mi-serve-"));
  writeFileSync(join(dir, "index.html"), "ok", "utf8");
  const server = await startServer(dir, 0);
  const { port } = server.address();
  try {
    const r200 = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(r200.status, 200);
    assert.equal(await r200.text(), "ok");

    const r400 = await fetch(`http://127.0.0.1:${port}/%E0%A4%A`);
    assert.equal(r400.status, 400);

    const r403 = await fetch(`http://127.0.0.1:${port}/..%2fpackage.json`);
    assert.equal(r403.status, 403);

    const r404 = await fetch(`http://127.0.0.1:${port}/missing.txt`);
    assert.equal(r404.status, 404);
  } finally {
    await new Promise((r) => server.close(r));
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the browser scripts know their own addresses from those of another company", () => {
  for (const url of ["http://127.0.0.1:5173/?year=1", "http://localhost:5173/", "data:image/png;base64,AA", "blob:http://localhost:1/x"]) assert.ok(isOwn(url), url);
  for (const url of ["https://fonts.googleapis.com/css", "http://localhost.example.com/", "http://127.0.0.1.example.com/", "//cdn.example.com/x.js"]) assert.ok(!isOwn(url), url);
  const live = "https://a.github.io/map/";
  assert.ok(isOwn(`${live}data/x.json`, live) && !isOwn("https://a.github.io/other/", live) && !isOwn(live));
});
