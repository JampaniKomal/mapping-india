// npm run smoke — opens the built site in the installed Chrome and looks that a visit works: the map, the
// names and the list on a desktop, a tap on a phone, a state's card with its sources, the border editor, a link with
// rubbish in it, an address without a page, and the map without a network. Run it after `npm run build` and `npm run build:web`.
// With an address (`npm run smoke -- https://jampanikomal.github.io/mapping-india`) it visits the published map.
// Pictures are compared by scripts/screenshots.mjs, not here. Exits 1 if a check fails.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./serve.mjs";
import { faultsOf, launchChrome, settle } from "./lib/browser.mjs";
import { isMain } from "./lib/main.mjs";

const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };

/** The average red, green and blue of the 12 by 12 pixels around a place on the map. */
async function colorAt(page, lonLat) {
  const at = await page.evaluate((p) => window.atlas.map.project(p), lonLat);
  const png = await page.screenshot({ clip: { x: at.x - 6, y: at.y - 6, width: 12, height: 12 } });
  return page.evaluate(async (b64) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(image.width, image.height).getContext("2d");
    c.drawImage(image, 0, 0);
    const { data } = c.getImageData(0, 0, image.width, image.height), sum = [0, 0, 0];
    for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4] += data[i];
    return sum.map((v) => v / (data.length / 4));
  }, png.toString("base64"));
}

/** Each check gets `visit(address, context)`, which opens a page and waits until its map stands still. */
const CHECKS = {
  "a desktop: the map, the names, the list, and another year": async (visit) => {
    const { page, faults } = await visit("?year=1700", DESK);
    const { states, labels } = await page.evaluate(() => window.atlas.debug());
    assert.ok(states > 50 && labels > 10, `${states} states and ${labels} names`);
    assert.equal(await page.locator(".panel [data-state]").count(), Math.min(states, 40));
    const before = await colorAt(page, [79.1, 20.6]); // Nagpur: Mughal in 1700, Maratha in 1760
    await page.evaluate(() => window.atlas.setYear(1760, false));
    await settle(page);
    const after = await colorAt(page, [79.1, 20.6]);
    assert.ok(Math.hypot(...before.map((v, i) => v - after[i])) > 40, `the land kept its colour: ${before.map(Math.round)} and ${after.map(Math.round)}`);
    return faults;
  },
  "a phone: a tap on the map says who held the place": async (visit) => {
    const { page, faults } = await visit("?year=1700", PHONE);
    assert.equal(await page.locator(".panel .fold").getAttribute("aria-expanded"), "false");
    const { x, y } = await page.evaluate(() => window.atlas.map.project([77.2, 28.6]));
    await page.touchscreen.tap(x, y);
    await page.locator("#info-mughal").waitFor();
    await page.locator("#place-delhi").waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, "nothing hangs over the side");
    return faults;
  },
  "a state's card: its note and its sources": async (visit) => {
    const { page, faults } = await visit("?year=1700&state=mughal", DESK);
    await page.getByRole("heading", { name: "Sources" }).waitFor();
    assert.ok((await page.locator(".info li").count()) > 0);
    assert.match(await page.locator(".disclaimer").innerText(), /Not official boundaries/, "the disclaimer is always on screen (docs/POLICY.md)");
    assert.match(await page.locator(".info .badges").innerText(), /draft border/i);
    return faults;
  },
  "the border editor: a piece of land by click, one by name, and the form on GitHub": async (visit) => {
    const { page, faults } = await visit("?year=1700&state=mughal", DESK);
    await page.getByRole("button", { name: "Suggest a border change" }).click();
    const { x, y } = await page.evaluate(() => window.atlas.map.project([77.2, 28.6]));
    await page.mouse.click(x, y);
    assert.match(await page.locator(".edit .minus").innerText(), /Delhi/);
    await page.getByLabel("Or by its name").fill("Goa");
    await page.keyboard.press("Enter");
    assert.match(await page.locator(".edit .plus").innerText(), /Goa/);
    await page.getByLabel("Or by its name").fill("Patna"); // two places: the city, and a state in Orissa
    await page.keyboard.press("Enter");
    assert.doesNotMatch(await page.locator(".edit").innerText(), /Patna|Pataliputra/);
    await page.getByLabel("Or by its name").fill("Patna (Bihar)");
    await page.keyboard.press("Enter");
    assert.match(await page.locator(".edit").innerText(), /Pataliputra/);
    await page.getByLabel("Source, with the page").fill("Smith 1914 p.1");
    const to = new URL(await page.locator(".edit .send").getAttribute("href"));
    assert.equal(to.origin + to.pathname, "https://github.com/JampaniKomal/mapping-india/issues/new");
    assert.equal(to.searchParams.get("template"), "2-propose-a-border.yml");
    return faults;
  },
  "the border editor: a state the map does not have, from the end of the list to the form on GitHub": async (visit) => {
    const { page, faults } = await visit("?year=1450", DESK);
    const add = page.getByRole("button", { name: "Add a missing state" });
    for (let i = 0; i < 20 && !(await add.count()); i++) { // the list grows as one scrolls
      await page.locator(".panel [data-state]").last().scrollIntoViewIfNeeded();
      await page.waitForTimeout(100);
    }
    await add.click();
    await page.getByLabel("Name", { exact: true }).fill("Trial State");
    const { x, y } = await page.evaluate(() => window.atlas.map.project([77.2, 28.6]));
    await page.mouse.click(x, y);
    await page.getByLabel("Source, with the page").fill("Smith 1914 p.1");
    const q = new URL(await page.locator(".edit .send").getAttribute("href")).searchParams;
    assert.deepEqual(["template", "name", "year_from", "districts"].map((k) => q.get(k)), ["3-add-a-state.yml", "Trial State", "1450", "delhi"]);
    return faults;
  },
  "a phone: a tap on empty land leads to the editor, with that land in it": async (visit) => {
    const { page, faults } = await visit("?year=1750", PHONE);
    const { x, y } = await page.evaluate(() => window.atlas.map.project([72.35, 34.8])); // Swat, which had no state then
    await page.touchscreen.tap(x, y);
    await page.locator(".place").getByRole("button", { name: "Add a missing state" }).tap();
    assert.match(await page.locator(".edit .plus").innerText(), /Swat/);
    assert.equal(await page.getByLabel("From year").inputValue(), "1750");
    return faults;
  },
  "a link with rubbish in it opens the map all the same": async (visit) => {
    const { page, faults } = await visit("?year=abc&view=1,2,x&state=nobody&place=nowhere", DESK);
    assert.ok((await page.evaluate(() => window.atlas.debug().states)) > 0);
    return faults;
  },
  "an address without a page: a year opens the map, the rest says so": async (visit, { base, browser }) => {
    const { page } = await visit("1526/", DESK);
    assert.equal(await page.evaluate(() => window.atlas.now().year), 1526);
    const other = await browser.newPage();
    const answer = await other.goto(`${base}/nothing/here/`);
    assert.equal(answer.status(), 404);
    await other.getByRole("link", { name: "Open the map" }).waitFor();
    await other.close();
    return [];
  },
  "counting visits: nothing goes to Google before a yes, and a no or a stop is kept": async (_, { base, browser }) => {
    // The page asks only at its public address, so the files under test are shown there. Google's script is a stand-in.
    const home = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "package.json"), "utf8")).homepage;
    const context = await browser.newContext({ ...DESK, reducedMotion: "reduce", serviceWorkers: "block" });
    try {
      const asked = [];
      await context.route(`${home}**`, async (r) => r.fulfill({ response: await r.fetch({ url: r.request().url().replace(home, `${base}/`) }) }));
      await context.route(/google/, (r) => {
        asked.push(r.request().url());
        return r.fulfill({ contentType: "text/javascript", body: 'document.cookie = "map_ga=1; path=/mapping-india/; secure"' });
      });
      const page = await context.newPage(), faults = faultsOf(page, home);
      const cookies = async () => (await context.cookies()).map((c) => c.name);
      const open = async (address) => { await page.goto(home + address); await settle(page); };
      await open("?year=1700&state=mughal");
      assert.deepEqual([asked, await cookies()], [[], []], "before an answer");
      await page.locator(".ask").getByRole("button", { name: "No", exact: true }).click();
      await open("?year=1700");
      assert.equal(await page.locator(".ask").count(), 0, "it does not ask again");
      assert.deepEqual([asked, await cookies()], [[], []], "after a no");
      await page.getByRole("button", { name: "About this map" }).click();
      await page.getByRole("button", { name: "Count my visits" }).click();
      await page.waitForFunction(() => document.cookie.includes("map_ga"));
      assert.equal(asked.length, 1);
      assert.match(asked[0], /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-\w+$/, "the address says nothing about the map");
      const told = await page.evaluate(() => JSON.stringify([...document.getElementById("visit-count").contentWindow.dataLayer].map((a) => [...a])));
      assert.ok(told.includes(`"page_location":"${home}"`) && !/1700|mughal/.test(told), told);
      await page.getByRole("button", { name: "Stop, and delete the cookies" }).click();
      assert.deepEqual(await cookies(), []);
      await open("?year=1700");
      assert.equal(asked.length, 1, "after a stop");
      return faults.filter((f) => !f.includes("googletagmanager"));
    } finally {
      await context.close();
    }
  },
  "without a network, after one visit": async (visit) => {
    const { page, context, faults } = await visit("?year=1526", { ...DESK, serviceWorkers: "allow" });
    const needed = await page.evaluate(async () => JSON.parse((await (await fetch("sw.js")).text()).match(/NEEDED = (\[.*?\])/)[1]));
    assert.ok(needed.some((f) => f.includes("worker")), "MapLibre's worker is on the list of files to keep: without it the map waits for ever");
    const kept = async (files) => (await Promise.all([new URL("./", document.baseURI).href, ...files].map((f) => caches.match(f)))).every(Boolean);
    await page.waitForFunction(kept, needed, { timeout: 30_000, polling: 250 });
    const online = faults.splice(0);
    await context.setOffline(true);
    await page.reload();
    await settle(page);
    assert.ok((await page.evaluate(() => window.atlas.debug().labels)) > 10);
    // relief tiles that the first visit did not get to may be missing, nothing else
    return [...online, ...faults.filter((f) => f.startsWith("failed:") && !f.includes("/relief/"))];
  },
};

if (isMain(import.meta.url)) {
  const live = process.argv[2]?.replace(/\/*$/, "");
  const site = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
  if (!live && !(existsSync(join(site, "index.html")) && existsSync(join(site, "data", "atlas", "borders.json")))) {
    console.error("Build first: `npm run build` and `npm run build:web`.");
    process.exit(1);
  }
  const server = live ? null : await startServer(site, 0), base = live ?? `http://localhost:${server.address().port}`;
  const browser = await launchChrome();
  const run = async ([name, check]) => {
    const contexts = [];
    const visit = async (address, options) => {
      const context = await browser.newContext({ reducedMotion: "reduce", serviceWorkers: "block", ...options });
      contexts.push(context);
      const page = await context.newPage(), faults = faultsOf(page, live && `${live}/`);
      await page.goto(`${base}/${address}`);
      await settle(page);
      return { page, context, faults };
    };
    try {
      const faults = await check(visit, { base, browser });
      if (faults.length) throw new Error(faults.join(" | "));
      console.log(`ok   ${name}`);
      return true;
    } catch (e) {
      console.log(`FAIL ${name}: ${e.message}`);
      return false;
    } finally {
      for (const c of contexts) await c.close();
    }
  };
  try {
    // three at a time: they share the processor for drawing
    const waiting = Object.entries(CHECKS), results = [];
    await Promise.all([0, 1, 2].map(async () => { while (waiting.length) results.push(await run(waiting.shift())); }));
    process.exitCode = results.every(Boolean) ? 0 : 1;
  } finally {
    await browser.close();
    server?.close();
  }
}
