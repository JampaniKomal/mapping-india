// Spike 2 test: drives the editor page in installed Chrome and checks the pass criteria.
//   node spikes/editor/test.mjs
// 1. no errors on MapLibre 6; 2. a dragged vertex snaps exactly onto a neighbour's edge;
// 3. undo/redo; 4. midpoint insert; 5. draw a new polygon; 6. saved file passes validation;
// 7. the same drag works with touch on a phone-sized screen; 8. so does adding a vertex by touch.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { cpSync, writeFileSync, readFileSync, mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { startServer } from "../../scripts/serve.mjs";
import { loadData, validate } from "../../scripts/lib/validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const server = await startServer(root, 5199);
const browser = await chromium.launch({ channel: "chrome" });
const results = {};
const ok = (name, pass, info = "") => { results[name] = { pass, info }; console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${info}`); };
mkdirSync(join(here, "shots"), { recursive: true });

// In the page: find a vertex of the edited polygon that is 20–60 px from a neighbour's edge.
const findSnapTarget = () => {
  const { map, draw, editId } = window.spike;
  const own = draw.getSnapshotFeature(editId).geometry.coordinates[0];
  const others = draw.getSnapshot().filter((f) => f.id !== editId && f.geometry.type === "Polygon");
  const px = (c) => map.project(c);
  let best = null;
  for (let vi = 0; vi < own.length - 1; vi++) {
    const v = px(own[vi]);
    for (const f of others) {
      const ring = f.geometry.coordinates[0];
      for (let k = 0; k < ring.length - 1; k++) {
        const a = px(ring[k]), b = px(ring[k + 1]);
        const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
        let t = L ? ((v.x - a.x) * dx + (v.y - a.y) * dy) / L : 0;
        t = Math.max(0.2, Math.min(0.8, t)); // aim at the middle of the edge, not its ends
        const q = { x: a.x + t * dx, y: a.y + t * dy };
        const d = Math.hypot(q.x - v.x, q.y - v.y);
        if (d > 20 && d < 60 && (!best || d < best.d)) best = { d, vi, v, q, nid: f.id, seg: [ring[k], ring[k + 1]] };
      }
    }
  }
  return best;
};
// In the page: the longest on-screen edge of the edited polygon, its midpoint (px) and the
// direction straight out from it (perpendicular), so a drag moves away from both of its corners.
const findLongestEdge = () => {
  const r = spike.draw.getSnapshotFeature(spike.editId).geometry.coordinates[0];
  let best = null;
  for (let i = 0; i < r.length - 1; i++) {
    const a = spike.map.project(r[i]), b = spike.map.project(r[i + 1]);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (!best || len > best.len) best = { len, i, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nx: -(b.y - a.y) / len, ny: (b.x - a.x) / len };
  }
  return best;
};
// distance in degrees from point p to segment ab (planar lon/lat; Terra Draw snaps in screen space,
// so a few metres of difference is expected and is below the 4-decimal precision we save at)
const segDist = (p, [a, b]) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
};
const vertex = (page, i) => page.evaluate((i) => spike.draw.getSnapshotFeature(spike.editId).geometry.coordinates[0][i], i);
const nVerts = (page) => page.evaluate(() => spike.draw.getSnapshotFeature(spike.editId).geometry.coordinates[0].length);

async function open(ctx, polity = "chalukya") {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:5199/spikes/editor/?year=600&edit=${polity}`);
  await page.waitForFunction(() => window.spike && window.spike.editId, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  return { page, errors };
}

// ---------------- desktop ----------------
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const { page, errors } = await open(ctx);
  const info = await page.evaluate(() => ({ ml: spike.map.version, refused: spike.problems, n: spike.activeIds().length }));
  ok("loads on MapLibre " + info.ml, errors.length === 0 && info.refused.length === 0, `${info.n} states in 600 CE; refused: ${info.refused.length}; errors: ${errors.join(" | ")}`);

  // 2. snap
  const tgt = await page.evaluate(findSnapTarget);
  if (!tgt) ok("snap to neighbour edge", false, "no vertex 20–60 px from a neighbour edge");
  else {
    const before = await vertex(page, tgt.vi);
    await page.mouse.move(tgt.v.x, tgt.v.y);
    await page.mouse.down();
    const end = { x: tgt.q.x + 3, y: tgt.q.y + 2 }; // release a few px off the line: snapping must pull it on
    for (let s = 1; s <= 12; s++) await page.mouse.move(tgt.v.x + (end.x - tgt.v.x) * s / 12, tgt.v.y + (end.y - tgt.v.y) * s / 12);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const after = await vertex(page, tgt.vi);
    const d = segDist(after, tgt.seg);
    ok("snap to neighbour edge", d < 1e-4, `vertex ${tgt.vi} of chalukya → ${tgt.nid} edge; moved ${JSON.stringify(before)} → ${JSON.stringify(after)}; off the line by ${d.toExponential(2)}°`);

    // 3. undo / redo via the buttons
    await page.click("#undo"); await page.waitForTimeout(200);
    const undone = await vertex(page, tgt.vi);
    await page.click("#redo"); await page.waitForTimeout(200);
    const redone = await vertex(page, tgt.vi);
    ok("undo / redo", JSON.stringify(undone) === JSON.stringify(before) && JSON.stringify(redone) === JSON.stringify(after),
      `undo → ${JSON.stringify(undone)}, redo → ${JSON.stringify(redone)}`);
  }

  // 4. drag the midpoint of the longest on-screen edge to insert a vertex there
  const n0 = await nVerts(page);
  const mid = await page.evaluate(findLongestEdge);
  const drop = { x: mid.x + 20 * mid.nx, y: mid.y + 20 * mid.ny };
  await page.mouse.move(mid.x, mid.y); await page.waitForTimeout(50); await page.mouse.down();
  for (let s = 1; s <= 6; s++) await page.mouse.move(mid.x + (drop.x - mid.x) * s / 6, mid.y + (drop.y - mid.y) * s / 6);
  await page.mouse.up(); await page.waitForTimeout(300);
  const n1 = await nVerts(page);
  // the new vertex sits right after the edge's start and lands where we dropped it
  const nv = await page.evaluate((i) => spike.map.project(spike.draw.getSnapshotFeature(spike.editId).geometry.coordinates[0][i]), mid.i + 1);
  const off = Math.hypot(nv.x - drop.x, nv.y - drop.y);
  // within the snapping range of the drop point (it may snap onto a neighbour's border nearby)
  ok("insert vertex from midpoint", n1 === n0 + 1 && off < 8, `${n0} → ${n1} vertices; edge ${mid.i} (${mid.len.toFixed(0)} px); new vertex ${off.toFixed(1)} px from the drop point`);
  // Terra Draw records "insert" and "drag" as two history steps: undo twice removes it, redo twice restores it
  const steps = [];
  for (const b of ["#undo", "#undo", "#redo", "#redo"]) { await page.click(b); await page.waitForTimeout(200); steps.push(await nVerts(page)); }
  ok("undo / redo the insert", steps[1] === n0 && steps[3] === n1, `${n1} → undo ${steps[0]} → undo ${steps[1]} → redo ${steps[2]} → redo ${steps[3]} vertices`);
  await page.screenshot({ path: join(here, "shots", "edit-desk.png") });

  // 6. save → per-state file → validate in a scratch copy of the data folder
  const saved = await page.evaluate(async () => (await spike.save()).filter((o) => !o.file.startsWith("(")));
  const tmp = mkdtempSync(join(tmpdir(), "mi-editor-"));
  cpSync(join(root, "data"), join(tmp, "data"), { recursive: true });
  const base = validate(loadData(tmp, { staging: ["e0"] }));
  for (const s of saved) writeFileSync(join(tmp, s.file), s.text);
  const res = validate(loadData(tmp, { staging: ["e0"] }));
  const newErr = res.errors.filter((e) => !base.errors.includes(e));
  // compare against the original run through the same formatter: format-only differences
  // (CRLF, "74.0" vs "74") go away once step 2.1 normalises every file with one formatter
  const origRaw = readFileSync(join(root, saved[0].file), "utf8");
  const orig = (await page.evaluate((t) => spike.formatState(JSON.parse(t)), origRaw) + "\n").split("\n");
  const rawChanged = saved[0].text.split("\n").filter((l, i) => l !== origRaw.replace(/\r\n/g, "\n").split("\n")[i]).length;
  const now = saved[0].text.split("\n");
  const changed = now.filter((l, i) => l !== orig[i]).length;
  ok("saved file validates", saved.length === 1 && newErr.length === 0,
    `${saved.map((s) => s.file)}; new errors: ${newErr.join(" | ") || "none"}; lines changed: ${changed} of ${orig.length} after normalising format (${rawChanged} before)`);
  writeFileSync(join(here, "shots", "saved-chalukya.json"), saved[0].text);
  rmSync(tmp, { recursive: true, force: true });

  // 5. draw a new polygon with clicks, closing on the first point
  await page.click("#draw");
  const pts = [[640, 300], [720, 300], [720, 380], [640, 380], [640, 300]];
  for (const [x, y] of pts) { await page.mouse.click(x, y); await page.waitForTimeout(120); }
  const made = await page.evaluate(() => spike.draw.getSnapshot().filter((f) => String(f.id).startsWith("n") && f.properties.mode === "polygon").length);
  ok("draw new polygon", made === 1, `${made} new polygon(s)`);
  await ctx.close();
}

// ---------------- phone, touch ----------------
{
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });
  const { page, errors } = await open(ctx);
  const cdp = await ctx.newCDPSession(page);
  const tgt = await page.evaluate(findSnapTarget);
  if (!tgt) ok("touch drag + snap (phone)", false, "no target at phone zoom");
  else {
    const touch = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    const end = { x: tgt.q.x + 3, y: tgt.q.y + 2 };
    await touch("touchStart", tgt.v);
    for (let s = 1; s <= 12; s++) { await touch("touchMove", { x: tgt.v.x + (end.x - tgt.v.x) * s / 12, y: tgt.v.y + (end.y - tgt.v.y) * s / 12 }); await page.waitForTimeout(16); }
    await touch("touchEnd");
    await page.waitForTimeout(300);
    const after = await vertex(page, tgt.vi);
    const d = segDist(after, tgt.seg);
    const center = await page.evaluate(() => spike.map.getCenter().toArray());
    ok("touch drag + snap (phone)", d < 1e-4 && errors.length === 0, `off the line by ${d.toExponential(2)}°; map centre after drag ${center.map((c) => c.toFixed(3))}; errors: ${errors.join(" | ")}`);
  }
  // add a vertex with a finger: zoom in on the state first (as a user would), then drag a midpoint
  {
    const touch = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
    await page.evaluate(() => {
      const r = spike.draw.getSnapshotFeature(spike.editId).geometry.coordinates[0];
      const xs = r.map((c) => c[0]), ys = r.map((c) => c[1]);
      spike.map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 40, animate: false });
    });
    await page.waitForTimeout(300);
    const n0 = await nVerts(page);
    const mid = await page.evaluate(findLongestEdge);
    const drop = { x: mid.x + 30 * mid.nx, y: mid.y + 30 * mid.ny };
    await touch("touchStart", mid);
    for (let s = 1; s <= 10; s++) { await touch("touchMove", { x: mid.x + (drop.x - mid.x) * s / 10, y: mid.y + (drop.y - mid.y) * s / 10 }); await page.waitForTimeout(16); }
    await touch("touchEnd");
    await page.waitForTimeout(300);
    const n1 = await nVerts(page);
    const nv = await page.evaluate((i) => spike.map.project(spike.draw.getSnapshotFeature(spike.editId).geometry.coordinates[0][i]), mid.i + 1);
    const off = Math.hypot(nv.x - drop.x, nv.y - drop.y);
    ok("touch insert vertex (phone)", n1 === n0 + 1 && off < 12 && errors.length === 0, `${n0} → ${n1} vertices; edge ${mid.i} (${mid.len.toFixed(0)} px); new vertex ${off.toFixed(1)} px from the finger; errors: ${errors.join(" | ")}`);
  }
  await page.screenshot({ path: join(here, "shots", "edit-phone.png") });
  await ctx.close();
}

writeFileSync(join(here, "results.json"), JSON.stringify(results, null, 2));
await browser.close();
server.close();
