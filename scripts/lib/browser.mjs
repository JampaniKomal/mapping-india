// What every script that opens the site in a browser shares (smoke, screenshots, snapshot, share pages):
// the browser, how to wait until the map has finished drawing, and what went wrong on the way.
import { chromium } from "playwright";

/** The installed Chrome (Playwright's own Chromium would need a download), with software WebGL
 * (SwiftShader), so the map draws the same whatever the graphics card. */
export function launchChrome() {
  return chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
}

/** Whether an address belongs to the page itself: the scripts serve the site under either name of this computer,
 * and `npm run smoke` can also visit the published map (`live`, its address). */
export const isOwn = (url, live) => /^(data:|blob:|http:\/\/(localhost|127\.0\.0\.1):)/.test(url) || (!!live && url.startsWith(live));

/** What goes wrong in a page from now on, one line each: errors in the code, files that do not come, and
 * anything asked of another host (the site promises that nothing is). */
export function faultsOf(page, live) {
  const faults = [];
  page.on("pageerror", (e) => faults.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && faults.push(m.text()));
  page.on("response", (r) => r.status() >= 400 && faults.push(`${r.status()} ${r.url()}`));
  page.on("request", (r) => isOwn(r.url(), live) || faults.push(`another host: ${r.url()}`));
  page.on("requestfailed", (r) => faults.push(`failed: ${r.url()}`));
  return faults;
}

// A page that never comes to rest would hold the script for ever.
const REST = 45_000;
const inTime = (rest) => {
  let clock;
  const late = new Promise((_, no) => (clock = setTimeout(() => no(new Error(`the map did not come to rest in ${REST / 1000} s`)), REST)));
  return Promise.race([rest, late]).finally(() => clearTimeout(clock));
};

/** Waits for the app, its fonts, the map and its tiles, then the fades (300 ms) and the panel's
 * transitions, then one more full frame, so a picture shows the end state. */
export async function settle(page) {
  await page.waitForFunction(() => window.atlas, null, { timeout: 30_000 });
  await inTime(
    page.evaluate(async () => {
      const { map } = window.atlas;
      await document.fonts.ready;
      if (!(map.loaded() && map.areTilesLoaded())) await new Promise((r) => map.once("idle", r));
    }),
  );
  await page.waitForTimeout(700);
  await idle(page);
}

/** Redraws the map and waits until it is idle (every tile and source drawn). */
export function idle(page) {
  return inTime(
    page.evaluate(
      () =>
        new Promise((r) => {
          // resolve with nothing: the event holds the whole map, which takes seconds to send to Node
          window.atlas.map.once("idle", () => r());
          window.atlas.map.triggerRepaint();
        }),
    ),
  );
}
