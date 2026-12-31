// Counting visits with Google Analytics. It asks first: without a yes, nothing goes to Google and no cookie is set
// (docs/DECISIONS.md, 31 Dec 2026). Google's script runs in a page of its own, web/count.html, which says why.
const HOME = "jampanikomal.github.io"; // only the published map counts: not a copy, a fork or a test
const KEY = "mapping-india-count";
const FRAME = "visit-count";

type Signals = { globalPrivacyControl?: boolean; doNotTrack?: string | null };

/** Whether to ask at all: on the published map, and not a browser that already says no by itself. */
export const mayAsk = (host: string, browser: Signals): boolean => host === HOME && !browser.globalPrivacyControl && browser.doNotTrack !== "1";

/** What this browser's visitor said: yes, no, or nothing yet (null). */
export function answer(): boolean | null {
  try {
    const said = localStorage.getItem(KEY);
    return said === "yes" ? true : said === "no" ? false : null;
  } catch {
    return null; // storage is switched off
  }
}

/** Remember the answer, and begin or stop counting. */
export function decide(yes: boolean) {
  try {
    localStorage.setItem(KEY, yes ? "yes" : "no");
  } catch {
    // storage is switched off: the answer holds until the page is closed
  }
  if (yes) count();
  else stop();
}

/** Open the counter's page, unseen. */
export function count() {
  if (document.getElementById(FRAME)) return;
  const frame = document.createElement("iframe");
  frame.id = FRAME;
  frame.src = new URL("count.html", document.baseURI).href;
  frame.title = "Visit counter";
  frame.tabIndex = -1;
  frame.ariaHidden = "true";
  frame.style.cssText = "position: fixed; width: 1px; height: 1px; border: 0; opacity: 0; pointer-events: none";
  document.body.append(frame);
}

/** Close it, and take away the cookies it set (their names begin with "map_ga"). */
function stop() {
  document.getElementById(FRAME)?.remove();
  const path = new URL("./", document.baseURI).pathname;
  for (const c of document.cookie.split("; ")) {
    const name = c.split("=")[0]!;
    if (!name.startsWith("map_ga")) continue;
    for (const domain of ["", `; domain=${location.hostname}`]) document.cookie = `${name}=; path=${path}${domain}; max-age=0; secure`;
  }
}
