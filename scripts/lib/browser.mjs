// What every script that opens the site in a browser shares (smoke, screenshots, snapshot, share pages):
// the browser, how to wait until the map has finished drawing, and what went wrong on the way.
import { chromium } from "playwright";

/** The installed Chrome (Playwright's own Chromium would need a download), with software WebGL
 * (SwiftShader), so the map draws the same whatever the graphics card. */
export function launchChrome() {
  return chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
}

/** What goes wrong in a page from now on, one line each: errors in the code, files that do not come. */
export function faultsOf(page) {
  const faults = [];
  page.on("pageerror", (e) => faults.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && faults.push(m.text()));
  page.on("response", (r) => r.status() >= 400 && faults.push(`${r.status()} ${r.url()}`));
  page.on("requestfailed", (r) => faults.push(`failed: ${r.url()}`));
  return faults;
}

/** Waits for the app, its fonts, the map and its tiles, then the fades (300 ms) and the panel's
 * transitions, then one more full frame, so a picture shows the end state. */
export async function settle(page) {
  await page.waitForFunction(() => window.atlas, null, { timeout: 30_000 });
  await page.evaluate(async () => {
    const { map } = window.atlas;
    await document.fonts.ready;
    if (!(map.loaded() && map.areTilesLoaded())) await new Promise((r) => map.once("idle", r));
  });
  await page.waitForTimeout(700);
  await idle(page);
}

/** Redraws the map and waits until it is idle (every tile and source drawn). */
export function idle(page) {
  return page.evaluate(
    () =>
      new Promise((r) => {
        // resolve with nothing: the event holds the whole map, which takes seconds to send to Node
        window.atlas.map.once("idle", () => r());
        window.atlas.map.triggerRepaint();
      }),
  );
}
