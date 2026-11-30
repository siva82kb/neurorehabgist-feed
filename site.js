// Neurorehab Gist public page: loads papers.json and filters it in the browser by date range,
// topic and search text. The filter lives in the address, so a view can be shared as a link.

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
const iso = d => d.toLocaleDateString("sv");
const longDate = s => new Date(s + "T12:00").toLocaleDateString("en-GB", {weekday: "long", day: "numeric", month: "long", year: "numeric"});
const COMPACT = document.body.dataset.view === "compact";
let issues = [];

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return iso(d);
}

function setRange(range) {
  const latest = issues.length ? issues[0].date : iso(new Date());
  $("from").value = range === "today" ? latest : range === "all" ? "" : daysAgo(range - 1);
  $("to").value = range === "today" ? latest : "";
}

// The first `k` authors, then the last one (usually the senior author): "A, B, … Z".
// Everyone is listed when there are only one more than that.
function authorList(p, k) {
  const a = p.authors;
  return a.length <= k + 1 ? a.join(", ") : `${a.slice(0, k).join(", ")}, … ${a[a.length - 1]}`;
}

// Compact view: one row per paper, title then a single line of details; no card.
function rowHtml(p) {
  const authors = authorList(p, 2);
  // Who and where in grey; the kind of study stands out, since that is what people scan for.
  const details = [esc(authors), p.journal && `<span class="journal">${esc(p.journal)}</span>`,
                   p.pub_date && `<span class="date">${esc(p.pub_date)}</span>`,
                   p.study_type && `<span class="kind">${esc(p.study_type)}</span>`].filter(Boolean).join(" · ");
  return `<article class="row">
    <h3><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a></h3>
    <div class="details">${details}${p.preprint ? `<span class="badge">Preprint</span>` : ""}${p.late ? `<span class="badge late">${esc(p.late)}</span>` : ""}</div>
  </article>`;
}

function paperHtml(p) {
  if (COMPACT) return rowHtml(p);
  const authors = authorList(p, 3);
  const tags = [p.study_type && `<span class="tag type">${esc(p.study_type)}</span>`,
                ...p.tags.map(t => `<span class="tag">${esc(t)}</span>`)].filter(Boolean).join("");
  return `<article class="paper">
    <div class="kicker">${esc(p.journal)}${p.pub_date ? " · " + esc(p.pub_date) : ""}${p.preprint ? `<span class="badge">Preprint</span>` : ""}${p.late ? `<span class="badge late">${esc(p.late)}</span>` : ""}</div>
    <h3><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a></h3>
    <div class="authors">${esc(authors)}</div>
    <div class="tags">${tags}</div>
    ${p.topics.length ? `<div class="topics">${p.topics.map(esc).join(" · ")}</div>` : ""}
  </article>`;
}

// Only the sources that could not be reached that day, in small print; nothing if all worked.
function coverageHtml(issue) {
  const left = (issue.processing || []).map(x => `the ${esc(x.name)} proceedings (${x.remaining} paper${x.remaining !== 1 ? "s" : ""} to go)`);
  const processing = left.length
    ? `<p class="processing">Still being reviewed: ${left.join(", ")}. More picks from there in the coming issues.</p>` : "";
  return processing + failedHtml(issue);
}

function failedHtml(issue) {
  const failed = issue.coverage.filter(x => x.state === "failed").map(x => x.label);
  return failed.length
    ? `<p class="missed">✗ Not reached that day: ${esc(failed.join(", "))}. ${failed.length > 1 ? "Their" : "Its"} papers arrive in a later issue.</p>` : "";
}

function render() {
  const from = $("from").value, to = $("to").value, topic = $("topic").value;
  const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean);
  const match = p => (!topic || p.topics.includes(topic)) && words.every(w =>
    [p.title, p.journal, p.study_type, ...p.authors, ...p.tags, ...p.topics].join(" ").toLowerCase().includes(w));
  const shown = issues.filter(i => (!from || i.date >= from) && (!to || i.date <= to))
    .map(i => ({...i, papers: i.papers.filter(match)}))
    .filter(i => i.papers.length || (!topic && !words.length));
  const n = shown.reduce((a, i) => a + i.papers.length, 0);
  const days = shown.filter(i => i.papers.length).length;
  $("summary").textContent = `${n} paper${n === 1 ? "" : "s"} in ${days} issue${days === 1 ? "" : "s"}`
    + (from || to ? ` · ${from || "start"} to ${to || "today"}` : " · all dates");
  $("issues").innerHTML = shown.map(i => `<section class="issue">
      <h2>${longDate(i.date)} <span>${i.papers.length ? `${i.papers.length} paper${i.papers.length === 1 ? "" : "s"}` : "No papers picked"}</span></h2>
      ${coverageHtml(i)}${i.papers.length ? `<div class="papers">${i.papers.map(paperHtml).join("")}</div>` : ""}</section>`).join("")
    || `<p class="empty">No papers match. Try a wider date range.</p>`;

  const params = new URLSearchParams();
  for (const [k, v] of [["from", from], ["to", to], ["topic", topic], ["q", $("q").value.trim()]]) if (v) params.set(k, v);
  history.replaceState(null, "", params.toString() ? "?" + params : location.pathname);
  $("other-view").href = (COMPACT ? "cards.html" : "index.html") + location.search;  // keep the filter
}

document.addEventListener("click", e => {
  const range = e.target.dataset.range;
  if (!range) return;
  setRange(range === "today" || range === "all" ? range : +range);
  render();
});
for (const id of ["from", "to", "topic", "q"]) $(id).addEventListener("input", render);

fetch("papers.json").then(r => r.json()).then(data => {
  issues = data.issues;
  $("generated").textContent = `Updated ${new Date(data.generated).toLocaleString("en-GB", {dateStyle: "medium", timeStyle: "short"})}`;
  const params = new URLSearchParams(location.search);
  if ([...params.keys()].length) {
    for (const id of ["from", "to", "topic", "q"]) $(id).value = params.get(id) || "";
  } else {
    setRange("all");   // everything by default, so a search covers every paper unless a range is chosen
  }
  render();
}).catch(() => { $("summary").textContent = "Could not load the papers. Please try again later."; });

// Missed paper / feedback: open the reader's mail program with the message filled in. The
// address is joined here from two halves in the page.
(function () {
  const form = document.getElementById("suggest");
  if (!form) return;
  const to = form.dataset.u + "@" + form.dataset.d;
  const mail = (subject, body) => {
    location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const doi = document.getElementById("s-doi").value.trim();
    const name = document.getElementById("s-name").value.trim();
    if (!doi) return;
    mail(`[NRGist] Missed paper: ${doi}`,
         `Paper: ${doi}\nSuggested by: ${name || "(not given)"}\n\nWhy it belongs (optional):\n`);
  });
  document.querySelectorAll(".fb-mail").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    mail("[NRGist] Feedback", "");
  }));
})();
