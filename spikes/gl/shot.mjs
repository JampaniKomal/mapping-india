// One-off screenshots of the spike at 530 CE (desktop + phone) into spikes/gl/shots/.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { startServer } from "../../scripts/serve.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const server = await startServer(join(here, "..", ".."), 5198);
const b = await chromium.launch({ channel: "chrome" });
for (const [name, vp, dsf] of [["desk", { width: 1280, height: 800 }, 1], ["phone", { width: 412, height: 915 }, 2]]) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: dsf });
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`http://127.0.0.1:5198/spikes/gl/?year=${process.argv[2] || 530}&mode=state`);
  await p.waitForFunction(() => window.spike && document.querySelectorAll(".lbl").length, null, { timeout: 15000 });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: join(here, "shots", `timeline-${name}.png`) });
  console.log(name, errs);
}
await b.close(); server.close();
