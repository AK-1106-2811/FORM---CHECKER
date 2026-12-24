import { createAudit } from "./audit.js";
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
        s?.cfg &&
        Object.hasOwn(exercises, s.cfg.key) &&
        Number.isFinite(s.cfg.target) &&
        Number.isFinite(s.cfg.tempo) &&
        Array.isArray(s.reps) &&
        Number.isFinite(s.date) &&
        s.reps.length &&
        s.reps.every(
          (r) =>
            r && ["seconds", "peak", "out", "back", "confidence"].every((k) => Number.isFinite(r[k])),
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
      "observed_low_deg",
      "observed_high_deg",
      "technique_flags",
      "working_side",
      "review_times_s",
      "model_intervals_in_set",
      "model_alerts_in_set",
      "check_at_s",
      "manual_deg",
      "tracked_at_check_deg",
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
        Number.isFinite(r.form?.low) ? r.form.low : "",
        Number.isFinite(r.form?.high) ? r.form.high : "",
        Array.isArray(r.form?.flags) ? r.form.flags.length : "",
        r.form ? (r.form.side === 0 ? "left" : "right") : "",
        Array.isArray(r.form?.moments)
          ? r.form.moments
              .filter(Number.isFinite)
              .map((t) => (t / 1000).toFixed(2))
              .join(" | ")
          : "",
        Array.isArray(s.screen) ? s.screen.length : "",
        Array.isArray(s.screen) ? s.screen.filter((v) => v?.flag).length : "",
        ...[r.audit?.seconds, r.audit?.manual, r.audit?.tracked].map((v) =>
          Number.isFinite(v) ? v : "",
        ),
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
const stamp = (t) => (t / 1000).toFixed(1) + "s";
function describeForm(container, form, joint, seek) {
  container.replaceChildren();
  const add = (text, cls = "") => {
    const p = document.createElement("p");
    p.textContent = text;
    p.className = cls;
    container.append(p);
    return p;
  };
  if (
    !form ||
    !Array.isArray(form.flags) ||
    ![form.low, form.high, form.start, form.end].every(Number.isFinite)
  ) {
    add("No continuous side-view measurement available.");
    return;
  }
  add(
    (form.side === 0 ? "Left" : "Right") +
      " " +
      joint.toLowerCase() +
      " · " +
      form.low +
      "–" +
      form.high +
      "° · " +
      stamp(form.start) +
      " to " +
      stamp(form.end),
    "evidence",
  );
  if (!form.flags.length) add("No pattern flagged in this interval.");
  form.flags.forEach((text, i) => {
    const p = add(text, "warn note");
    const time = form.moments?.[i];
    if (seek && Number.isFinite(time)) {
      const jump = document.createElement("button");
      jump.className = "jump";
      jump.textContent = "View " + stamp(time);
      jump.onclick = () => seek(time);
      p.append(jump);
    }
  });
}
function describeScreen(item) {
  const el = $("screen");
  const { frames, lost, screen } = item;
  if (!el) return;
  if (item.lite)
    el.textContent =
      "The second pose model recovered complete reps with fewer lost frames. Technique checks use only that pass.";
  const rate = frames ? Math.round(100 * (1 - lost / frames)) : null;
  $("tracking").textContent = rate == null ? "Tracking" : rate + "% of frames measured";
  $("trackBar").value = rate ?? 0;
  $("trackBar").hidden = rate == null;
  if (item.lite) return;
  if (!Array.isArray(screen) || !screen.length) {
    el.textContent = Array.isArray(screen)
      ? "Too little clear movement for a model reading."
      : "Review the visible movement and compare reps against your own targets.";
    return;
  }
  const flagged = screen.filter((s) => s.flag);
  el.textContent = flagged.length
    ? "Model flagged " +
      flagged.length +
      " of " +
      screen.length +
      " intervals for review. " +
      flagged
        .slice(0, 3)
        .map((s) => stamp(s.start) + "–" + stamp(s.end))
        .join(" · ") +
      (flagged.length > 3 ? " …" : "")
    : "No model alert in " + screen.length + " measured interval" + (screen.length === 1 ? "." : "s.");
  if (flagged.length) el.classList.add("warn");
}
const caveat =
  "Checks use a side view and trim brief extremes. A flag invites review. A clear reading can still miss a mistake. Camera angle, load and the movement variation affect these 2D estimates.";
const screenBlock = `<div class="trackingSummary"><strong id="tracking"></strong><progress max="100" id="trackBar" aria-label="Percentage of frames measured"></progress><p id="screen"></p></div>`;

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
    form: t.assess?.() ?? t.form,
    screen: t.screen,
    lite: !!t.lite,
  };
  const ex = exercises[cfg.key];
  if (!reps.length) {
    $("review").innerHTML =
      `<div class="headline"><h1>Partial movement</h1><button class="primary" id="again">New set</button></div>
    <section class="panel block"><h2>${ex[0]} · 0 full reps</h2>
    <p>Only part of the movement was visible. Missing the start or finish can look like limited range. Record another set from the starting position through the full return.</p>
    ${screenBlock}<h3>Longest visible movement</h3><div id="setForm"></div><p class="dim">${caveat}</p><p id="partialReason"></p></section>`;
    describeForm($("setForm"), item.form, ex[1]);
    describeScreen(item);
    $("partialReason").textContent = reason;
    if (clip) {
      const el = document.createElement("video");
      el.controls = true;
      el.muted = true;
      el.playsInline = true;
      el.className = "partialVideo";
      objectURL = URL.createObjectURL(clip);
      el.src = objectURL;
      $("partialReason").after(el);
    }
    $("again").onclick = () => home(cfg);
    return;
  }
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
 <section class="panel block technique"><div><h2>${icon("scan-line")} Technique check</h2><div id="setForm"></div>
 <details><summary>How to read this</summary><p>Shown above is the longest continuous movement. Individual reps may differ. ${caveat}</p><p>When available, the experimental model reviews up to ten seconds at a time. It can flag a movement pattern without identifying a specific mistake. Personal targets are scored separately.</p></details></div>
 ${screenBlock}</section>
 <div class="reviewgrid">
 <div class="panel block">
 ${
   history
     ? `<div class="between"><h2>Pose replay</h2><span class="dim">Side view · 2D</span></div>
 <div class="replayStack gridbg"><video id="original" muted playsinline hidden></video><canvas class="replay" id="replay"></canvas></div>
 ${clip ? '<div class="line"><label for="footage">Show original clip</label><input id="footage" role="switch" type="checkbox" checked></div>' : ""}
 <div class="flex scrub"><button class="icon" aria-label="Play or pause replay" id="play">${icon("play")}</button><input id="scrub" type="range" min="0" max="1000" value="500" aria-label="Rep progress"><b id="clock"></b></div>
 <div class="line"><span class="accent" id="reading"></span><label class="ghost">Compare<select id="compare"><option value="">Off</option>${reps.map((r, i) => `<option value="${i}">Rep ${i + 1}</option>`).join("")}</select></label></div>
 ${clip ? '<div class="audit"><div class="flex"><button id="markAngle" aria-pressed="false">Check angle</button><button id="undoPoint" hidden>Undo point</button></div><p id="auditOutput" aria-live="polite"></p></div>' : ""}
 <div id="trace"></div><p id="difference"></p>
 <p class="dim">The two halves of each rep line up at the turning point. The dashed line marks your angle target. Replay stays in memory until you leave the set.</p>`
     : `<h2>Rep times</h2>${chart([reps.map((r) => r.seconds)], Math.max(...reps.map((r) => r.seconds), cfg.tempo), cfg.tempo)}<p>Target shown in amber. Only measurements were saved.</p>`
 }
 </div>
 <div class="panel block">
 <h2>Rep breakdown</h2>
 <p>${insights(reps, cfg)}</p>
 <div id="markers" class="markers" aria-label="Reps to review"></div>
 <p class="dim">Only full cycles count. ${cfg.key === "press" ? "Start with bent elbows, press and return to bent elbows." : ex[5]} Partial movements at the edges of a clip are excluded.</p>
 <div class="table spacer"><table><thead><tr><th>Rep</th><th>${ex[1]}</th><th>Tempo</th><th>Feedback</th></tr></thead>
 <tbody>${reps.map((r, i) => `<tr id="row${i}"><td><button data-rep="${i}">${i + 1}</button></td><td>${r.peak}°</td><td>${r.seconds.toFixed(2)}s</td><td class="${r.timeOK && r.rangeOK ? "good" : "warn"}">${r.rangeOK ? (r.timeOK ? "On target" : r.seconds < cfg.tempo ? "Fast" : "Slow") : "Short " + Math.abs(r.peak - cfg.target) + "°"}</td></tr>`).join("")}</tbody></table></div>
 <h3 id="repTitle"></h3><p id="split"></p><div id="repForm"></div>
 <button id="match" class="spacer">${icon("crosshair")}Use this rep as target</button>
 <p class="dim">Targets round to 5° and 0.5s. A rep counts as on target when it reaches the angle and falls within 20% of the tempo (minimum tolerance 0.45s). Consistency compares variation in duration with your average.</p>
 <p id="extra" class="warn"></p>
 </div></div>`;
  describeScreen(item);
  if (item.form) describeForm($("setForm"), item.form, ex[1]);
  else $("setForm").textContent = "No continuous technique reading available.";
  if (item.form && !item.form.flags?.length && reps.some((r) => r.form?.flags?.length)) {
    $("setForm").lastElementChild.textContent =
      "Some reps have individual flags. Select a highlighted rep to inspect the frame.";
  }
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
      if (put([item, ...get().filter((s) => s.date !== item.date)])) {
        $("save").disabled = true;
        $("save").textContent = "Saved locally";
      } else $("extra").textContent = "Storage unavailable. Download the CSV to keep your results.";
    };
  let selected = 0,
    playing = false;
  const audit = clip
    ? createAudit(ex[1], $("replay"), pause, render, () => {
        if ($("save")?.disabled) {
          $("save").disabled = false;
          $("save").textContent = "Update saved set";
        }
      })
    : null;
  const cmp = () => (!history || $("compare").value === "" ? null : Number($("compare").value));
  function render() {
    const fraction = +$("scrub").value / 1000,
      other = cmp();
    const at = (i) => atPhase(history[i], reps[i], fraction);
    const f = at(selected),
      g = other == null ? null : at(other);
    if (
      clip &&
      $("footage").checked &&
      $("original").readyState >= 1 &&
      Math.abs($("original").currentTime - f.t / 1000) > 0.001
    )
      $("original").currentTime = f.t / 1000;
    if (!audit?.draw(f, reps[selected])) {
      draw($("replay"), g, { key: cfg.key, ghost: true });
      draw($("replay"), f, { key: cfg.key, clear: false });
    }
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
    describeForm(
      $("repForm"),
      r.form,
      ex[1],
      history
        ? (time) => {
            pause();
            const offset = (time - history[i][0].t) / 1000;
            $("scrub").value = clamp(
              offset <= r.out ? (500 * offset) / r.out : 500 + (500 * (offset - r.out)) / r.back,
              0,
              1000,
            );
            render();
            $("replay").scrollIntoView({ block: "center" });
          }
        : null,
    );
    document
      .querySelectorAll("[data-rep]")
      .forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.rep === i)));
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
    if (!clip && [r.audit?.seconds, r.audit?.manual, r.audit?.tracked].every(Number.isFinite)) {
      const detail = document.createElement("p");
      detail.textContent =
        "At " +
        stamp(r.audit.seconds) +
        " · Manual " +
        r.audit.manual +
        "° · Tracked " +
        r.audit.tracked +
        "°";
      $("repForm").append(detail);
    }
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
    $("scrub").value = 500;
    for (const o of $("compare").options) o.disabled = o.value === String(i);
    if (cmp() === i) $("compare").value = "";
    const data = (j) =>
      Array.from({ length: 81 }, (_, k) => atPhase(history[j], reps[j], k / 80).value);
    $("trace").innerHTML = chart([data(i), cmp() === null ? [] : data(cmp())], 180, cfg.target);
    render();
  }
  const flagged = reps.map((r, i) => (r.form?.flags?.length ? i : -1)).filter((i) => i >= 0);
  if (flagged.length) {
    $("markers").textContent = "Review";
    for (const i of flagged) {
      const btn = document.createElement("button");
      btn.textContent = "Rep " + (i + 1);
      btn.onclick = () => {
        pick(i);
        $("repForm").scrollIntoView({ block: "nearest" });
      };
      $("markers").append(btn);
    }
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
        audit?.close();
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
      audit?.close();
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
    flagged.length
      ? flagged[0]
      : history && reps.length > 1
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
