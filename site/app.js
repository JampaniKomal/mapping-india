/* Mapping India: map + timeline. Reads data/atlas.json (built by `npm run build`). */
(() => {
  // The GitHub repo that "Report a mistake" and "Edit this border" link to.
  const REPO = "JampaniKomal/mapping-india";

  const params = new URLSearchParams(location.search);
  const VIDEO = params.has("video");
  if (VIDEO) document.body.classList.add("video");
  // On phones start with the list folded so the map is visible.
  if (!VIDEO && window.innerWidth < 720) {
    document.getElementById("side").classList.add("collapsed");
    document.getElementById("sideToggle").setAttribute("aria-expanded", "false");
  }

  const $ = (id) => document.getElementById(id);
  const fmtYear = (y) => (y < 0 ? `${-y} BCE` : `${y} CE`);
  const fmtArea = (km2) => (km2 >= 1e6 ? `${(km2 / 1e6).toFixed(1)}M km²` : `${Math.round(km2 / 1000)}k km²`);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const OPACITY = { high: 0.55, medium: 0.45, low: 0.32 };

  const map = L.map("map", {
    zoomControl: !VIDEO, attributionControl: true, zoomSnap: 0.25,
    minZoom: 3, maxZoom: 8, worldCopyJump: false,
    maxBounds: [[-5, 45], [48, 110]],
  });
  // Leave room for the floating panels so the south isn't hidden behind the timeline.
  const narrow = window.innerWidth < 720;
  const viewParam = (params.get("view") || "").split(",").map(Number);
  const startBounds = viewParam.length === 4 && viewParam.every(Number.isFinite)
    ? [[viewParam[1], viewParam[0]], [viewParam[3], viewParam[2]]]
    : [[6, 64], [37, 96]];
  map.fitBounds(startBounds, VIDEO
    ? { paddingTopLeft: [300, 20], paddingBottomRight: [380, 20] }
    : narrow
      ? { paddingTopLeft: [0, 80], paddingBottomRight: [0, 150] }
      : { paddingTopLeft: [20, 20], paddingBottomRight: [330, 150] });

  // The basemap, all Natural Earth (public domain) and served from this site (basemap/README.md):
  // land, then lakes, the relief shading (transparent tiles, z3-6, stretched beyond), then rivers,
  // all under the state shapes. No modern borders or labels.
  for (const [name, z] of [["land", 150], ["water", 160], ["rivers", 250]]) map.createPane(name).style.zIndex = z;
  const tiles = L.tileLayer("basemap/relief/{z}/{x}/{y}.webp", {
    minZoom: 3, maxZoom: 8, minNativeZoom: 3, maxNativeZoom: 6,
    bounds: [[-2, 50], [45, 105]],
    attribution: "Relief, rivers, coast: Natural Earth &middot; Borders: Mapping India contributors (drafts)",
  }).addTo(map);
  const loadJson = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json(); });
  loadJson("data/land.json").then((land) => L.geoJSON(land, {
    pane: "land", interactive: false,
    style: { color: "#93a9b1", weight: 0.7, fillColor: "#efe8d8", fillOpacity: 1 },
  }).addTo(map)).catch((e) => console.error(e));
  loadJson("basemap/lakes.json").then((lakes) => L.geoJSON(lakes, {
    pane: "water", interactive: false,
    style: { color: "#93a9b1", weight: 0.5, fillColor: "#b9ccd3", fillOpacity: 1 },
  }).addTo(map)).catch((e) => console.error(e));
  loadJson("basemap/rivers.json").then((rivers) => L.geoJSON(rivers, {
    pane: "rivers", interactive: false,
    filter: (f) => f.properties.scalerank <= 7, // the bigger rivers only
    style: (f) => ({ color: "#7c9fb0", weight: Math.max(0.5, 2 - 0.2 * f.properties.scalerank), lineCap: "round", lineJoin: "round" }),
  }).addTo(map)).catch((e) => console.error(e));
  // One-line disclaimer, always visible next to the credits.
  map.attributionControl.setPrefix(
    `Historical borders are approximate, not official boundaries · <a href="#about" class="about-link">About</a>`
  );

  // About dialog: the (i) button, the link in the credits line, and #about in the URL all open it.
  const about = $("about");
  const openAbout = () => { if (!about.open) about.showModal(); };
  $("aboutBtn").onclick = openAbout;
  document.addEventListener("click", (e) => {
    if (e.target.closest('a[href="#about"]')) { e.preventDefault(); openAbout(); }
  });
  about.addEventListener("click", (e) => { if (e.target === about) about.close(); }); // click on backdrop
  if (location.hash === "#about" && !VIDEO) openAbout();

  const shapes = L.layerGroup().addTo(map);
  const labels = L.layerGroup().addTo(map);
  const capitals = L.layerGroup().addTo(map);

  const updateZoomClass = () => document.body.classList.toggle("zoom-low", map.getZoom() < 4.75);
  map.on("zoomend", updateZoomClass);
  updateZoomClass();

  let atlas, polById, year, activeKey = "", selected = null, playing = false;
  const layerByPolity = new Map();

  function activeTerritories(y) {
    return atlas.territories
      .filter((t) => t.from <= y && y < t.to)
      .sort((a, b) => b.area_km2 - a.area_km2);
  }

  function labelSize(km2) {
    return km2 > 900000 ? "xl" : km2 > 250000 ? "lg" : km2 > 60000 ? "md" : "sm";
  }

  function styleFor(t, highlighted) {
    const p = polById[t.polity];
    return {
      color: p.color, weight: highlighted ? 3 : 1.4, opacity: 0.9,
      fillColor: p.color, fillOpacity: Math.min(0.75, OPACITY[t.confidence] + (highlighted ? 0.18 : 0)),
      dashArray: t.confidence === "low" ? "5 4" : null,
    };
  }

  function drawYear(y) {
    const act = activeTerritories(y);
    const key = act.map((t) => `${t.polity}:${t.from}`).join("|");
    if (key !== activeKey) {
      activeKey = key;
      shapes.clearLayers(); labels.clearLayers(); capitals.clearLayers(); layerByPolity.clear();
      // Draw small shapes last so they sit on top of big neighbours.
      for (const t of [...act]) {
        const layer = L.geoJSON(t.geometry, { style: styleFor(t, t.polity === selected) });
        layer.on("click", () => select(t.polity));
        layer.on("mouseover", () => highlight(t.polity, true));
        layer.on("mouseout", () => highlight(t.polity, false));
        layer.addTo(shapes);
        layerByPolity.set(t.polity, { layer, t });
        const p = polById[t.polity];
        L.marker([t.label[1], t.label[0]], {
          interactive: false, keyboard: false,
          icon: L.divIcon({ className: `polity-label ${labelSize(t.area_km2)}`, html: `<span>${esc(shortName(t.name || p.name))}</span>`, iconSize: [0, 0] }),
        }).addTo(labels);
      }
      for (const p of atlas.polities) {
        for (const c of p.capitals || []) {
          if (c.from <= y && y < c.to && layerByPolity.has(p.id)) {
            L.circleMarker([c.coordinates[1], c.coordinates[0]], {
              radius: 4, color: "#2a2017", weight: 1.5, fillColor: "#f8f3e8", fillOpacity: 1,
            }).bindTooltip(`${esc(c.name)} <span style="opacity:.7">(${esc(p.name)})</span>`, { className: "capital-tip", direction: "top", offset: [0, -4] })
              .addTo(capitals);
          }
        }
      }
      renderList(act);
      requestAnimationFrame(declutterLabels);
    }
    renderEvent(y);
    if (selected) renderInfo(selected, y);
  }

  // Labels were added biggest-state first; hide any label that collides with one already shown.
  function declutterLabels() {
    const kept = [];
    labels.eachLayer((m) => {
      const el = m.getElement();
      if (!el) return;
      el.style.visibility = "";
      const span = el.firstElementChild;
      if (!span || getComputedStyle(el).display === "none") return;
      const r = span.getBoundingClientRect();
      const pad = 2;
      const hit = kept.some((k) => r.left < k.right + pad && r.right > k.left - pad && r.top < k.bottom + pad && r.bottom > k.top - pad);
      if (hit) el.style.visibility = "hidden";
      else kept.push(r);
    });
  }
  map.on("zoomend", () => requestAnimationFrame(declutterLabels));
  // Label widths change once the web font arrives, so check again then.
  document.fonts?.ready.then(() => requestAnimationFrame(declutterLabels));
  window.addEventListener("resize", () => requestAnimationFrame(declutterLabels));

  function shortName(name) {
    return name.replace(/\s*\(.*\)\s*/, "").replace(/ (Empire|Dynasty|Kingdom)$/i, "");
  }

  function highlight(id, on) {
    const entry = layerByPolity.get(id);
    if (entry) entry.layer.setStyle(styleFor(entry.t, on || id === selected));
    document.querySelectorAll(`.polity-list li[data-id="${id}"]`).forEach((li) => li.classList.toggle("active", on || id === selected));
  }

  function renderList(act) {
    const list = $("polityList");
    if (!act.length) {
      list.innerHTML = `<li class="empty">No mapped states this year yet. Add one!</li>`;
      return;
    }
    list.innerHTML = act.map((t) => {
      const p = polById[t.polity];
      return `<li data-id="${p.id}" class="${p.id === selected ? "active" : ""}" tabindex="0">
        <span class="swatch" style="background:${p.color}"></span>
        <span class="name">${esc(t.name || p.name)}</span>
        <span class="area">${fmtArea(t.area_km2)}</span></li>`;
    }).join("");
  }

  $("polityList").addEventListener("click", (e) => {
    const li = e.target.closest("li[data-id]");
    if (li) select(li.dataset.id, true);
  });
  $("polityList").addEventListener("keydown", (e) => {
    const li = e.target.closest("li[data-id]");
    if (li && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); select(li.dataset.id, true); }
  });
  $("polityList").addEventListener("mouseover", (e) => { const li = e.target.closest("li[data-id]"); if (li) highlight(li.dataset.id, true); });
  $("polityList").addEventListener("mouseout", (e) => { const li = e.target.closest("li[data-id]"); if (li) highlight(li.dataset.id, false); });

  function select(id, fly) {
    const prev = selected;
    selected = id;
    if (prev && prev !== id) highlight(prev, false);
    highlight(id, true);
    renderInfo(id, year);
    $("sideBody").scrollTop = 0;
    const side = $("side");
    if (side.classList.contains("collapsed")) { side.classList.remove("collapsed"); $("sideToggle").setAttribute("aria-expanded", "true"); }
    if (fly) {
      const entry = layerByPolity.get(id);
      if (entry) map.flyToBounds(entry.layer.getBounds(), { padding: [60, 60], maxZoom: 6, duration: 0.6 });
    }
  }

  function renderInfo(id, y) {
    const p = polById[id];
    const ts = atlas.territories.filter((t) => t.polity === id);
    const from = Math.min(...ts.map((t) => t.from)), to = Math.max(...ts.map((t) => t.to));
    const cur = ts.find((t) => t.from <= y && y < t.to);
    const src = cur ? cur.sources.map((k) => atlas.sources[k]).filter(Boolean) : [];
    // The state's real file: data/staging/<era>/ until step 6.0 moves e0 into data/polities/ (review B2).
    const file = (p.files && p.files[0]) || `data/polities/${id}.json`;
    const editUrl = `https://github.com/${REPO}/edit/main/${file}`;
    const issueUrl = `https://github.com/${REPO}/issues/new?` + new URLSearchParams({
      title: `Border fix: ${p.name} (${cur ? `${cur.from}-${cur.to}` : "dates"})`,
      body: `**Polity:** ${p.name} (\`${id}\`)\n**Year viewed:** ${y}\n\n**What's wrong:**\n\n**Source (book, page or plate):**\n`,
    });
    const info = $("info");
    info.hidden = false;
    info.innerHTML = `
      <button class="close" aria-label="Close details">&times;</button>
      <h2><span class="swatch" style="background:${p.color}"></span>${esc(p.name)}</h2>
      <p class="span">${fmtYear(from)} – ${fmtYear(to - 1)} on this map</p>
      <p>${esc(p.summary || "")}</p>
      ${cur ? `<div class="snapshot">
        <div><b>${cur.name ? `${esc(cur.name)} · ` : ""}${fmtYear(cur.from)} – ${fmtYear(cur.to - 1)}</b></div>
        <div>${esc(cur.note || "")}</div>
        <div style="margin-top:6px"><span class="badge ${cur.confidence}">${cur.confidence} confidence</span>${cur.status === "draft" ? `<span class="badge draft">draft border</span>` : ""}</div>
      </div>` : `<div class="snapshot">Not on the map in ${fmtYear(y)}.</div>`}
      ${src.length ? `<h3>Sources</h3><ul>${src.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.citation)}</a>` : esc(s.citation)}</li>`).join("")}</ul>` : ""}
      <div class="actions">
        ${p.wikipedia ? `<a href="${esc(p.wikipedia)}" target="_blank" rel="noopener">Wikipedia</a>` : ""}
        <a href="${esc(issueUrl)}" target="_blank" rel="noopener">Report a mistake</a>
        <a href="${esc(editUrl)}" target="_blank" rel="noopener">Edit this border</a>
      </div>`;
    info.querySelector(".close").onclick = () => {
      const prev = selected; selected = null; info.hidden = true; highlight(prev, false);
    };
  }

  function renderEvent(y) {
    const cap = $("eventCaption");
    let ev = null;
    for (const e of atlas.events) { if (e.year <= y && y - e.year < (VIDEO ? 12 : 20)) ev = e; }
    if (!ev) { cap.hidden = true; return; }
    cap.hidden = false;
    cap.innerHTML = `<b>${fmtYear(ev.year)}</b>${esc(ev.text)}`;
  }

  function setYear(y, { updateUrl = true } = {}) {
    year = Math.max(atlas.range.from, Math.min(atlas.range.to - 1, Math.round(y)));
    $("slider").value = year;
    $("yearLabel").textContent = fmtYear(year);
    $("sideTitle").textContent = `In power · ${fmtYear(year)}`;
    drawYear(year);
    if (VIDEO) {
      const r = atlas.range;
      $("videoProgress").firstElementChild.style.width = `${((year - r.from) / (r.to - 1 - r.from)) * 100}%`;
    }
    if (updateUrl && !VIDEO) scheduleUrl();
  }

  let urlTimer;
  function scheduleUrl() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const u = new URL(location.href);
      u.searchParams.set("year", year);
      history.replaceState(null, "", u);
    }, 250);
  }

  // Playback
  let last = 0, acc = 0;
  function tick(ts) {
    if (!playing) return;
    if (last) acc += ((ts - last) / 1000) * Number($("speed").value);
    last = ts;
    if (acc >= 1) {
      const step = Math.floor(acc); acc -= step;
      if (year + step >= atlas.range.to) { setYear(atlas.range.to - 1); return setPlaying(false); }
      setYear(year + step);
    }
    requestAnimationFrame(tick);
  }
  function setPlaying(on) {
    playing = on;
    document.body.classList.toggle("playing", on);
    $("play").setAttribute("aria-label", on ? "Pause" : "Play");
    if (on) {
      if (year >= atlas.range.to - 1) setYear(atlas.range.from);
      last = 0; acc = 0; requestAnimationFrame(tick);
    }
  }

  function wireControls() {
    $("slider").addEventListener("input", (e) => { setPlaying(false); setYear(+e.target.value); });
    $("play").onclick = () => setPlaying(!playing);
    $("stepBack").onclick = () => { setPlaying(false); setYear(year - 1); };
    $("stepFwd").onclick = () => { setPlaying(false); setYear(year + 1); };
    $("sideToggle").onclick = () => {
      const side = $("side");
      side.classList.toggle("collapsed");
      $("sideToggle").setAttribute("aria-expanded", String(!side.classList.contains("collapsed")));
    };
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("input, select, textarea")) return;
      if (e.key === "ArrowLeft") { setPlaying(false); setYear(year - (e.shiftKey ? 10 : 1)); }
      else if (e.key === "ArrowRight") { setPlaying(false); setYear(year + (e.shiftKey ? 10 : 1)); }
      else if (e.key === " ") { e.preventDefault(); setPlaying(!playing); }
    });

    const { from, to } = atlas.range;
    $("rangeStart").textContent = fmtYear(from);
    $("rangeEnd").textContent = fmtYear(to - 1);
    const s = $("slider");
    s.min = from; s.max = to - 1;
    $("ticks").innerHTML = atlas.events.map((e) =>
      `<span class="tick" style="left:${((e.year - from) / (to - 1 - from)) * 100}%" title="${esc(fmtYear(e.year))}: ${esc(e.text)}" data-year="${e.year}"></span>`
    ).join("");
    $("ticks").addEventListener("click", (e) => {
      const t = e.target.closest(".tick");
      if (t) { setPlaying(false); setYear(+t.dataset.year); }
    });
  }

  // Exposed for the video renderer and for debugging.
  window.atlasApi = {
    setYear: (y) => setYear(y, { updateUrl: false }),
    get year() { return year; },
  };
  let resolveReady;
  window.atlasReady = new Promise((r) => (resolveReady = r));

  const dataFile = /^[\w.-]+\.json$/.test(params.get("data") || "") ? params.get("data") : "atlas.json";
  fetch(`data/${dataFile}`)
    .then((r) => { if (!r.ok) throw new Error(`atlas.json: HTTP ${r.status}`); return r.json(); })
    .then((data) => {
      atlas = data;
      polById = Object.fromEntries(atlas.polities.map((p) => [p.id, p]));
      wireControls();
      const start = Number(params.get("year"));
      setYear(Number.isFinite(start) && params.has("year") ? start : atlas.range.from, { updateUrl: false });
      let done = false;
      const finish = () => { if (!done) { done = true; resolveReady(true); } };
      tiles.once("load", finish);
      setTimeout(finish, 8000); // don't hang forever if tiles are slow
    })
    .catch((err) => {
      document.body.insertAdjacentHTML("beforeend",
        `<div class="card" style="top:40%;left:50%;transform:translateX(-50%);padding:16px 20px">Could not load map data (${esc(err.message)}). Run <code>npm run build</code> first.</div>`);
    });
})();
