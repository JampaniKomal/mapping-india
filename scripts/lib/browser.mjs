// What every script that photographs the site shares (screenshots, snapshot, share pages): the
// browser and how to wait until the map has finished drawing.
import { chromium } from "playwright";

/** The installed Chrome (Playwright's own Chromium would need a download), with software WebGL
 * (SwiftShader), so the map draws the same whatever the graphics card. */
export function launchChrome() {
  return chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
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
