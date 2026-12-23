export const $ = (id) => document.getElementById(id);
export const icon = (id) =>
  `<svg aria-hidden="true" class="ic"><use href="/studio/vendor/icons.svg#${id}"/></svg>`;
export function header(bar = false) {
  $("header").innerHTML =
    `<div class="shell"><a href="/" class="brand"><img src="/studio/mark.svg" alt="">FormChecker</a>
 <nav><a id="trainNav" class="${bar ? "" : "selected"}" href="/#studio">${icon("scan-line")}Studio</a><a class="${bar ? "selected" : ""}" href="/vbt.html">${icon("activity")}Bar path</a><a id="historyNav" href="/#history">${icon("history")}History</a></nav>
 <div class="tools"><button id="prefs" title="Settings" aria-label="Settings" class="icon">${icon("settings")}</button></div></div>`;
  document.querySelectorAll("[data-i]").forEach((el) => (el.outerHTML = icon(el.dataset.i)));
}
export function expand(el) {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (el.requestFullscreen) el.requestFullscreen().catch(() => el.classList.toggle("expanded"));
  else el.classList.toggle("expanded");
}
export function metric(name, value, unit, ico) {
  return `<div class="panel metric"><div class="flex">${icon(ico)}${name}</div><strong>${value}</strong> <span>${unit}</span></div>`;
}
export function download(name, rows) {
  const blob = new Blob([rows.map((r) => r.join(",")).join("\r\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
