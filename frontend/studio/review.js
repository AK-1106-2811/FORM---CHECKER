import { $, icon, metric, download } from "./ui.js";
import { mean, summary, exercises, atPhase, clamp } from "./motion.js";
import { draw } from "./draw.js";
const storage = "formchecker.sessions.v1";
let raf, observer, objectURL;
export function stopReplay() {
  cancelAnimationFrame(raf);
  observer?.disconnect();
  observer = null;
  if (objectURL) {
    URL.revokeObjectURL(objectURL);
    objectURL = null;
  }
}
function get() {
  try {
    const rows = JSON.parse(localStorage.getItem(storage) ?? "[]");
    return rows.filter(
      (s) =>
        Object.hasOwn(exercises, s.cfg.key) &&
        Number.isFinite(s.date) &&
        s.reps.length &&
        s.reps.every((r) =>
          ["seconds", "peak", "out", "back", "confidence"].every((k) => Number.isFinite(r[k])),
        ),
    );
  } catch {
    return [];
  }
}
function put(rows) {
  try {
    localStorage.setItem(storage, JSON.stringify(rows));
    return true;
  } catch {
    return false;
  }
}
function exportSets(rows) {
  download("formchecker-" + Date.now(), [
    [
      "date",
      "exercise",
      "rep",
      "target_angle_deg",
      "target_seconds",
      "peak_angle_deg",
      "movement_s",
      "outbound_s",
      "return_s",
      "visibility_pct",
      "range_hit",
      "tempo_hit",
    ],
    ...rows.flatMap((s) =>
      s.reps.map((r, i) => [
        new Date(s.date).toISOString(),
        exercises[s.cfg.key][0],
        i + 1,
        +s.cfg.target,
        +s.cfg.tempo,
        r.peak,
        r.seconds,
        r.out,
        r.back,
        r.confidence,
        +r.rangeOK,
        +r.timeOK,
      ]),
    ),
  ]);
}
function chart(groups, max, target) {
  const paths = groups
    .map((series, i) =>
      series.length
        ? `<polyline fill="none" stroke="${i ? "#72cfff" : "#c0fc54"}" stroke-width="2.5" vector-effect="non-scaling-stroke" points="${series.map((x, j) => [(j * 500) / (series.length - 1 || 1), 94 - (x / max) * 88].join(",")).join(" ")}"/>`
        : "",
    )
    .join("");
  return `<svg viewBox="0 0 500 100" preserveAspectRatio="none" class="chart" aria-label="Movement plot"><path d="M0 6H500M0 50H500M0 94H500" stroke="#373c40"/>${target ? `<path d="M0 ${94 - (target / max) * 88}h500" stroke="#f6c470" stroke-dasharray="5 5"/>` : ""}${paths}</svg>`;
}
function insights(reps, cfg) {
  const last = reps.at(-1),
    first = reps[0],
    n = reps.length;
  const delta = last.back - first.back;
  const details =
    n < 2
      ? "Complete two reps to compare return times."
      : Math.abs(delta) < 0.01
        ? "The first and last return times matched."
        : `The return took ${Math.abs(delta).toFixed(2)}s ${delta >= 0 ? "longer" : "less"} on the last rep than the first.`;
  const range = reps.filter((r) => r.rangeOK).length,
    timing = reps.filter((r) => r.timeOK).length;
  return `${range} of ${n} reached ${+cfg.target}°. ${timing} matched your ${+cfg.tempo}s tempo. ${details}`;
}
export function showReview(t, kind, home, reason = "", clip) {
  const { cfg, reps, history } = t,
    m = summary(reps),
    demo = kind === "demo",
    saved = kind === "saved";
  const item = {
    date: t.date ?? Date.now(),
    cfg,
    reps,
    frames: t.frames,
    lost: t.lost,
    skipped: t.skipped,
  };
  const ex = exercises[cfg.key];
  const best = reps
    .map((r, i) => [
      i,
      Math.abs(r.peak - cfg.target) / 15 +
        Math.abs(r.seconds - cfg.tempo) / cfg.tempo +
        (r.rangeOK ? 0 : 1) +
        (r.timeOK ? 0 : 1),
    ])
    .sort((a, b) => a[1] - b[1])[0][0];
  $("review").innerHTML =
    `<div class="headline"><h1>${demo ? "Demo set" : saved ? "Saved set" : "Set review"}</h1>
 <div class="flex wrap"><button id="export">${icon("download")}CSV</button>
 ${demo || saved ? "" : '<button id="save">' + icon("bookmark") + "Save set</button>"}
 <button id="again" class="primary">${icon("rotate-ccw")}New set</button></div></div>
 <h2 class="spacer">${ex[0]} <span class="dim">· ${demo ? "Simulated movement" : new Date(item.date).toLocaleString()}</span></h2>
 <div class="metrics">${metric("Reps", m.count, "/ " + Number(cfg.goal), "repeat-2") + metric("On target", m.hit, "/ " + m.count, "target") + metric("Avg. tempo", m.tempo.toFixed(2), "s", "timer") + metric("Tempo consistency", m.consistency === null ? "—" : m.consistency + "%", "", "activity")}</div>
 <div class="reviewgrid">
 <div class="panel block">
 ${
   history
     ? `<div class="between"><h2>Pose replay</h2><span class="dim">Side view · 2D</span></div>
 <div class="replayStack gridbg"><video id="original" muted playsinline hidden></video><canvas class="replay" id="replay"></canvas></div>
 ${clip ? '<div class="line"><label for="footage">Show original clip</label><input id="footage" role="switch" type="checkbox" checked></div>' : ""}
 <div class="flex scrub"><button class="icon" aria-label="Play or pause replay" id="play">${icon("play")}</button><input id="scrub" type="range" min="0" max="1000" value="500" aria-label="Rep progress"><b id="clock"></b></div>
 <div class="line"><span class="accent" id="reading"></span><label class="ghost">Compare<select id="compare"><option value="">Off</option>${reps.map((r, i) => `<option value="${i}">Rep ${i + 1}</option>`).join("")}</select></label></div>
 <div id="trace"></div><p id="difference"></p>
 <p class="dim">The two halves of each rep line up at the turning point. The dashed line marks your angle target. Replay stays in memory until you leave the set.</p>`
     : `<h2>Rep times</h2>${chart([reps.map((r) => r.seconds)], Math.max(...reps.map((r) => r.seconds), cfg.tempo), cfg.tempo)}<p>Target shown in amber. Only measurements were saved.</p>`
 }
 </div>
 <div class="panel block">
 <h2>Rep breakdown</h2>
 <p>${insights(reps, cfg)}</p>
 <p class="dim">Only full cycles count. ${cfg.key === "press" ? "Start with bent elbows, press and return to bent elbows." : ex[5]} Partial movements at the edges of a clip are excluded.</p>
 <div class="table spacer"><table><thead><tr><th>Rep</th><th>${ex[1]}</th><th>Tempo</th><th>Feedback</th></tr></thead>
 <tbody>${reps.map((r, i) => `<tr id="row${i}"><td><button data-rep="${i}">${i + 1}</button></td><td>${r.peak}°</td><td>${r.seconds.toFixed(2)}s</td><td class="${r.timeOK && r.rangeOK ? "good" : "warn"}">${r.rangeOK ? (r.timeOK ? "On target" : r.seconds < cfg.tempo ? "Fast" : "Slow") : "Short " + Math.abs(r.peak - cfg.target) + "°"}</td></tr>`).join("")}</tbody></table></div>
 <h3 id="repTitle"></h3><p id="split"></p>
 <button id="match" class="spacer">${icon("crosshair")}Use this rep as target</button>
 <p class="dim">Targets round to 5° and 0.5s. A rep counts as on target when it reaches the angle and falls within 20% of the tempo (minimum tolerance 0.45s). Consistency compares variation in duration with your average.</p>
 <p id="extra" class="warn"></p>
 </div></div>`;
  $("extra").textContent = [
    reason,
    t.skipped ? t.skipped + " short or interrupted movements excluded." : "",
    t.lost
      ? t.lost +
        " of " +
        t.frames +
        " frames excluded. Angles reflect visible frames only and may miss the deepest point."
      : "",
  ].join(" ");
  $("again").onclick = () =>
    home({ key: cfg.key, goal: +cfg.goal, target: +cfg.target, tempo: +cfg.tempo });
  $("export").onclick = () => exportSets([item]);
  if ($("save"))
    $("save").onclick = () => {
      if (put([item, ...get()])) {
        $("save").disabled = true;
        $("save").textContent = "Saved locally";
      } else $("extra").textContent = "Storage unavailable. Download the CSV to keep your results.";
    };
  let selected = 0,
    playing = false;
  const cmp = () => (!history || $("compare").value === "" ? null : Number($("compare").value));
  function render() {
    const fraction = +$("scrub").value / 1000,
      other = cmp();
    const at = (i) => atPhase(history[i], reps[i], fraction);
    const f = at(selected),
      g = other == null ? null : at(other);
    if (clip && $("footage").checked && $("original").readyState >= 1)
      $("original").currentTime = f.t / 1000;
    draw($("replay"), g, { key: cfg.key, ghost: true });
    draw($("replay"), f, { key: cfg.key, clear: false });
    $("clock").textContent = ((f.t - history[selected][0].t) / 1000).toFixed(2) + "s";
    $("reading").textContent = "Rep " + (selected + 1) + " · " + f.value + "°";
    $("difference").textContent = g
      ? "Rep " +
        (other + 1) +
        " at this phase is " +
        g.value +
        "°. Difference " +
        Math.abs(f.value - g.value) +
        "°."
      : "Choose another rep to overlay its joint path.";
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    if (history) $("play").innerHTML = icon("play");
  }
  function pick(i) {
    selected = i;
    pause();
    document
      .querySelectorAll("[data-rep]")
      .forEach((b) => b.closest("tr").classList.toggle("pick", +b.dataset.rep === i));
    const r = reps[i];
    $("repTitle").textContent =
      "Rep " + (i + 1) + " · " + (i === best ? "Closest to targets" : r.peak + "°");
    $("split").textContent =
      "Out " +
      r.out.toFixed(2) +
      "s · Return " +
      r.back.toFixed(2) +
      "s · Joint visibility " +
      r.confidence +
      "%" +
      (r.gaps ? " · " + r.gaps + " missing frames" : "");
    $("match").onclick = () =>
      home({
        key: cfg.key,
        target: clamp(
          Math.round(r.peak / 5) * 5,
          cfg.key === "press" ? 135 : 40,
          cfg.key === "press" ? 175 : 135,
        ),
        tempo: clamp(Math.round(2 * r.seconds) / 2, 1, 10),
      });
    if (!history) return;
    for (const o of $("compare").options) o.disabled = o.value === String(i);
    if (cmp() === i) $("compare").value = "";
    const data = (j) =>
      Array.from({ length: 81 }, (_, k) => atPhase(history[j], reps[j], k / 80).value);
    $("trace").innerHTML = chart([data(i), cmp() === null ? [] : data(cmp())], 180, cfg.target);
    render();
  }
  document.querySelectorAll("[data-rep]").forEach((b) => (b.onclick = () => pick(+b.dataset.rep)));
  if (history) {
    if (clip) {
      objectURL = URL.createObjectURL(clip);
      const video = $("original");
      video.hidden = false;
      video.src = objectURL;
      video.onloadedmetadata = () => {
        if (video.isConnected) render();
      };
      $("footage").onchange = () => {
        video.hidden = !$("footage").checked;
        render();
      };
    }
    $("compare").value = reps.length > 1 ? String(best) : "";
    $("compare").onchange = () => pick(selected);
    $("scrub").oninput = () => {
      pause();
      render();
    };
    $("play").onclick = () => {
      if (playing) {
        pause();
        return;
      }
      playing = true;
      $("play").innerHTML = icon("pause");
      const start = performance.now(),
        r = reps[selected];
      function advance(now) {
        const t = (now - start) / 1000;
        $("scrub").value = t < r.out ? (500 * t) / r.out : 500 + (500 * (t - r.out)) / r.back;
        render();
        if (t < r.seconds) raf = requestAnimationFrame(advance);
        else pause();
      }
      raf = requestAnimationFrame(advance);
    };
    observer = new ResizeObserver(render);
    observer.observe($("replay"));
  }
  pick(
    history && reps.length > 1
      ? reps.reduce(
          (idx, r, i) =>
            Math.abs(r.peak - reps[best].peak) > Math.abs(reps[idx].peak - reps[best].peak) ? i : idx,
          best === 0 ? 1 : 0,
        )
      : 0,
  );
}
export function showHistory(home, review) {
  const all = get();
  $("history").innerHTML =
    `<div class="headline"><h1>Training history</h1><button class="primary" id="new">New set ${icon("plus")}</button></div>
 <p>Measurements you choose to save stay in this browser. Clearing site data removes them.</p>
 ${
   all.length
     ? `<div class="between spacer wrap"><select id="filter" aria-label="Filter history"><option value="">All exercises</option>${Object.keys(
         exercises,
       )
         .filter((k) => all.some((s) => s.cfg.key === k))
         .map((k) => `<option value="${k}">${exercises[k][0]}</option>`)
         .join(
           "",
         )}</select><button id="allcsv">${icon("download")}Export CSV</button></div><div id="sets"></div>`
     : '<div class="panel block"><h2>No saved sets yet</h2><p>Complete a camera or video set and select Save set on the review screen. Demo sets stay separate.</p></div>'
 }`;
  $("new").onclick = () => home();
  if (!all.length) return;
  function refresh() {
    const rows = all.filter((s) => !$("filter").value || s.cfg.key === $("filter").value);
    $("allcsv").onclick = () => exportSets(rows);
    const total = summary(rows.flatMap((s) => s.reps));
    $("sets").innerHTML =
      `<div class="metrics">${metric("Sets", rows.length, "", "layers-2") + metric("Reps", total.count, "", "repeat-2") + metric("Avg. tempo", total.tempo.toFixed(2), "s", "timer") + metric("On target", Math.round((total.hit / total.count) * 100) + "%", "", "target")}</div>
   ${rows.length > 1 ? `<div class="panel block"><h2>On-target percentage</h2>${chart([rows.map((s) => (100 * summary(s.reps).hit) / s.reps.length).reverse()], 100)}<p>Oldest to newest · Each set uses its own targets.</p></div>` : ""}
   ${rows
     .map(
       (
         s,
         i,
       ) => `<div class="panel block between wrap"><div><h3>${exercises[s.cfg.key][0]}</h3><p>${new Date(s.date).toLocaleString()} · ${s.reps.length} reps · ${summary(s.reps).hit} on target</p></div>
   <div class="flex"><button data-open="${i}">Review</button><button data-remove="${i}" aria-label="Delete set">${icon("trash-2")}</button></div></div>`,
     )
     .join("")}`;
    document
      .querySelectorAll("[data-open]")
      .forEach((b) => (b.onclick = () => review(rows[+b.dataset.open], "saved")));
    document.querySelectorAll("[data-remove]").forEach(
      (b) =>
        (b.onclick = () => {
          const chosen = rows[+b.dataset.remove];
          if (confirm("Delete this saved set from this browser?")) {
            if (put(get().filter((s) => s.date !== chosen.date))) showHistory(home, review);
            else alert("Storage unavailable.");
          }
        }),
    );
  }
  $("filter").onchange = refresh;
  refresh();
}
