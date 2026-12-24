// The counts that the guides quote, compared with the data. A maintainer runs it now and then, and before a
// release; no pull request fails because of an old count.
//   npm run numbers              says which counts are out of date
//   npm run numbers -- --write   corrects them
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { booksIn, hasPage, loadData } from "./lib/validate.mjs";
import { isMain } from "./lib/main.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Everything the guides count. */
export function count({ polities, events, regions, sources }) {
  const names = (note) => booksIn(note, sources).length > 0;
  const borders = polities.flatMap((p) => p.data.territories), is = (confidence) => (t) => t.confidence === confidence;
  const wiki = (t) => t.sources.every((s) => s === "wikipedia"), lords = polities.flatMap((p) => p.data.overlords ?? []);
  const rest = borders.filter((t) => !hasPage(t.note)); // no page for the whole border
  const town = rest.filter((t) => /\bpp?\.\s?\d/.test(t.note)), other = rest.filter((t) => !town.includes(t)), early = borders.filter((t) => t.from < 650);
  const in1909 = (t) => t.from <= 1909 && t.to > 1909; // everyone with an overlord then was a princely state: Hunza and Nagar under Kashmir, the rest under the British
  const princely = polities.filter(({ data: p }) => p.territories.some(in1909) && p.overlords?.some(in1909));
  return {
    states: polities.length, borders: borders.length, events: events.length, pieces: regions.districts.length, groups: regions.groups.size, sources: Object.keys(sources).length - 1, // without Wikipedia
    low: borders.filter(is("low")).length, medium: borders.filter(is("medium")).length, high: borders.filter(is("high")).length,
    wiki: borders.filter(wiki).length, book: borders.filter((t) => !wiki(t)).length,
    page: borders.length - rest.length, noPage: rest.length, town: town.length, bookNoPage: other.filter((t) => names(t.note)).length, noBook: other.filter((t) => !names(t.note)).length,
    early: early.length, earlyLow: early.filter(is("low")).length, princely: princely.length, lords: lords.length, lordsWiki: lords.filter(wiki).length,
  };
}

/** Where a guide quotes counts: the words around them, with {name} for each count. */
export const QUOTES = {
  "README.md": ["{states} states, {borders} borders and {events} events", "{book} of the {borders} borders cite a book", "For {page} borders the note names the page", "The other {wiki} rest on Wikipedia alone", "**{pieces} pieces**"],
  "IMPACT.md": ["{states} states, {borders} borders, {events} events"],
  "CONTRIBUTING.md": ["Of the {borders} borders of the first version, {noPage} have no page"],
  "data/README.md": ["One file per state, {states} in all", "The {events} captions", "The {sources} books and other works", "The {pieces} pieces of land"],
  "docs/REGIONS.md": ["There are {pieces} of them, in {groups} regions"],
  "docs/WEAK_SPOTS.md": [
    "{states} states, {borders} borders.", "{book} borders cite a book", "{wiki} borders rest on English Wikipedia alone", "{low} borders are `low`, {medium} `medium` and {high} `high`",
    "{noPage} borders have no page for the whole border.** The notes of {town} give a page about one town only, {bookNoPage} name a book without a page, and {noBook} name no book",
    "{earlyLow} of the {early} borders are `low`", "{princely} are on the map", "for {lordsWiki} of {lords} periods",
  ],
  "web/src/About.svelte": ["whole pieces of land, {pieces} in all"],
};

const print = (n) => n.toLocaleString("en-US");

/** The text with the counts of today, and what was out of date. A quote that is no longer there is a mistake here or in the guide. */
export function refresh(text, quotes, counts) {
  const old = [];
  for (const quote of quotes) {
    const names = [...quote.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const words = new RegExp(quote.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(\\d[\\d,]*)"));
    const found = words.exec(text), now = quote.replace(/\{(\w+)\}/g, (_, name) => print(counts[name]));
    if (!found) throw new Error(`"${quote}" is not there`);
    if (found[0] === now) continue;
    old.push(...names.map((name, i) => [name, found[i + 1], print(counts[name])]).filter(([, was, is]) => was !== is).map(([name, was, is]) => `${name} ${was}, now ${is}`));
    text = text.replace(found[0], () => now);
  }
  return { text, old };
}

if (isMain(import.meta.url)) {
  const counts = count(loadData(root)), write = process.argv.includes("--write");
  let wrong = 0;
  for (const [file, quotes] of Object.entries(QUOTES)) {
    const was = readFileSync(join(root, file), "utf8"), { text, old } = refresh(was, quotes, counts);
    for (const line of old) console.log(`${file}: ${line}`);
    wrong += old.length;
    if (write && text !== was) writeFileSync(join(root, file), text);
  }
  console.log(wrong ? (write ? `${wrong} corrected.` : `${wrong} out of date; npm run numbers -- --write corrects them.`) : "Every count in the guides is right.");
}
