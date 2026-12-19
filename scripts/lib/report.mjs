// The build's problem report (out/build-report.md) and the list of problems the build stops on.
import { LARGE_KM2 } from "./cleanup.mjs";

const fmt = (n) => Math.round(n).toLocaleString("en-US");
const sum = (rows, k = "km2") => rows.reduce((n, r) => n + r[k], 0);
const years = (r) => `${r.from}–${r.to}`;

// The same fix often repeats over many slices; show it once, with the years it covers.
function group(rows, key) {
  const out = [];
  for (const r of rows) {
    const last = out.findLast((o) => o.k === key(r));
    if (last && last.to === r.from) last.to = r.to;
    else out.push({ ...r, k: key(r) });
  }
  return out;
}
const rowsOf = (slices, k) => slices.flatMap((s) => s[k].map((x) => ({ ...x, from: s.from, to: s.to })));
const owners = (g) => g.owners.map((o) => (g.owners.length > 1 ? `${o.id} ${Math.round((o.km2 / g.km2) * 100)}%` : o.id)).join(", ");

// errors: the cleanup went wrong (a bug, or a case it does not handle); the build stops.
// warnings: the data needs a person (a border to redraw); the build goes on.
export function problems(built, { atSea = 0, outside = 0 } = {}) {
  const errors = [], warnings = [];
  if (atSea) warnings.push(`${atSea} border snapshot(s) lie entirely at sea and are left out`);
  if (outside) warnings.push(`${outside} border snapshot(s) lie outside every era in data/staging/eras.json and are left out`);
  for (const { era, slices, capitals = [] } of built) {
    for (const s of slices) {
      const at = `${era.id} ${years(s)}`;
      for (const o of s.misplaced) errors.push(`${at}: the overlap of ${o.ids.join(" × ")} at ${o.at} went to ${o.got} (${Math.round(o.gotShare * 100)}%), but the rule picks ${o.want}`);
      if (s.overlapLeftKm2 >= 0.5) errors.push(`${at}: ${s.overlapLeftKm2.toFixed(1)} km² still claimed by two states after cleanup`);
      for (const u of s.unexplained) errors.push(`${at}: ${u.id} changed by ${fmt(u.km2)} km² more than the listed fixes explain`);
      for (const l of s.lost) errors.push(`${at}: ${fmt(l.km2)} km² at ${l.at} was claimed before cleanup and by no one after`);
    }
    const big = group(rowsOf(slices, "overlaps").filter((o) => o.km2 >= LARGE_KM2), (o) => `${o.ids}|${o.got}|${o.at}|${Math.round(o.km2)}`);
    for (const o of big) warnings.push(`${era.id} ${years(o)}: ${o.ids.join(" × ")} overlap by ${fmt(o.km2)} km² at ${o.at}; given to ${o.got} (${o.why}), but a border should be redrawn`);
    const hidden = group(slices.flatMap((s) => s.hidden.map((id) => ({ id, from: s.from, to: s.to }))), (h) => h.id);
    for (const h of hidden) warnings.push(`${era.id} ${years(h)}: ${h.id} is not on the map; higher-ranked neighbours cover all of it`);
    const left = group([...rowsOf(slices, "cracks"), ...rowsOf(slices, "open")], (c) => `${c.at}|${Math.round(c.km2)}`);
    for (const c of left) warnings.push(`${era.id} ${years(c)}: a thin crack of ${fmt(c.km2)} km² at ${c.at} is still open`);
    for (const c of group(capitals, (c) => `${c.polity}|${c.name}|${c.problem}`)) warnings.push(`${era.id} ${years(c)}: capital ${c.name} of ${c.polity} is ${c.problem.startsWith(c.polity) ? `shown, but ${c.problem}` : c.problem}`);
  }
  return { errors, warnings };
}

export function report(built, { gapKm, date, errors, warnings }) {
  const lines = [
    `# Build report`,
    "",
    `Made by \`npm run build\` on ${date}. Gap width ${gapKm} km. The cleanup is explained in \`scripts/lib/cleanup.mjs\` and \`spikes/cleanup/NOTES.md\`.`,
    "",
    `**The rule.** Where two states claim the same land, a reviewed border beats a draft, then higher confidence wins, then the smaller state wins. ` +
      `Gaps narrower than ${gapKm} km between states are filled; the neighbour with the longest shared edge gets the gap. ` +
      `Cracks are filled too: unclaimed strips under ${gapKm} km wide and at least ${2 * gapKm} km long. Each is split between the states along it, so that they meet halfway across. ` +
      `Shorter ones are corners, where borders meet at an angle wider than about 28°; they are the shape of the unclaimed land and are left as they are.`,
    "",
    "## Summary",
    "",
    "| Era | Years | Slices | Capitals | Overlaps given out (km²) | Gaps filled by mapshaper (km²) | Cracks filled (km²) | Corners left (km²) |",
    "|---|---|---|---|---|---|---|---|",
    ...built.map(({ era, file, slices }) => `| ${era.id} | ${era.from}–${era.to} | ${slices.length} | ${file.objects.capitals?.geometries.length ?? 0} | ${fmt(sum(rowsOf(slices, "overlaps")))} | ${fmt(sum(rowsOf(slices, "gaps")))} | ${fmt(sum(rowsOf(slices, "fills")))} | ${fmt(sum(rowsOf(slices, "corners")))} |`),
    "",
    "Areas are summed over slices, so a fix that holds for ten slices counts ten times.",
    "",
    "## Problems",
    "",
    ...(errors.length ? ["**The build stopped.** The cleanup went wrong here; this is a bug to fix in the build, not in the data:", "", ...errors.map((e) => `- ${e}`), ""] : []),
    ...(warnings.length ? ["For a person to fix in the data (the build decides these for now):", "", ...warnings.map((w) => `- ${w}`), ""] : []),
    ...(!errors.length && !warnings.length ? ["None.", ""] : []),
  ];
  for (const { era, slices } of built) {
    const ov = group(rowsOf(slices, "overlaps"), (o) => `${o.ids}|${o.got}|${o.at}|${Math.round(o.km2)}`);
    const gp = group(rowsOf(slices, "gaps"), (g) => `${g.owners.map((o) => o.id)}|${g.at}|${Math.round(g.km2)}`);
    const fl = group(rowsOf(slices, "fills"), (f) => `${f.owners.map((o) => o.id)}|${f.at}|${Math.round(f.km2)}`);
    lines.push(
      `## ${era.id} (${era.from}–${era.to})`,
      "",
      `### Every overlap (${ov.length}, repeats over consecutive slices shown once)`,
      "",
      "| Years | States | Size (km²) | Around (lon, lat) | Given to | Why |",
      "|---|---|---|---|---|---|",
      ...ov.map((o) => `| ${years(o)} | ${o.ids.join(" × ")} | ${fmt(o.km2)} | ${o.at} | ${o.got} | ${o.why} |`),
      "",
      `### Every gap filled by mapshaper (${gp.length})`,
      "",
      "| Years | Size (km²) | Around (lon, lat) | Given to |",
      "|---|---|---|---|",
      ...gp.map((g) => `| ${years(g)} | ${fmt(g.km2)} | ${g.at} | ${owners(g)} |`),
      "",
      `### Every crack filled by our crack fill (${fl.length})`,
      "",
      "| Years | Size (km²) | Long (km) | Around (lon, lat) | Given to | Shared edge (km) |",
      "|---|---|---|---|---|---|",
      ...fl.map((f) => `| ${years(f)} | ${fmt(f.km2)} | ${fmt(f.longKm)} | ${f.at} | ${owners(f)} | ${f.contact.map((c) => `${c.id} ${fmt(c.km)}`).join(", ")} |`),
      "",
      "### Slice by slice",
      "",
      "| Years | States | Overlaps (km²) | Gaps filled (km²) | Cracks filled (km²) | Corners left (km²) | Time (ms) |",
      "|---|---|---|---|---|---|---|",
      ...slices.map((s) => `| ${years(s)} | ${s.count} | ${fmt(sum(s.overlaps))} | ${fmt(sum(s.gaps))} | ${fmt(sum(s.fills))} | ${fmt(sum(s.corners))} | ${s.ms} |`),
      "",
    );
  }
  return lines.join("\n");
}
