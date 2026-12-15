import { startsteg, stegFor, finnSteg, nodeForAspekt, faktaVurdering } from "./trening.js";

const KARTLEGGING = "kartleggar-2P-status"; // written by the mapper, read-only here
const FRAMGANG = "trening-2P-framgang";
const app = document.getElementById("app");

let bank;
let framgang = { fusjon: {}, stor: {} };
let vis = null; // state of the open view

// ---------- helpers ----------

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
const tekst = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");

function renderMath(el) {
  window.renderMathInElement?.(el, {
    delimiters: [{ left: "$", right: "$", display: false }],
    throwOnError: false,
  });
}

function teikn(html, tilTopp = false) {
  app.innerHTML = html;
  renderMath(app);
  if (tilTopp) {
    const h = app.querySelector("h1");
    h?.setAttribute("tabindex", "-1");
    h?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
}

const ETIKETT = { heilt: "Kan", truleg: "Truleg", delvis: "Delvis", ikkje: "Øv på", ukjend: "Ikkje kartlagt" };
const TEIKN = { heilt: "✓", truleg: "✓", delvis: "~", ikkje: "!", ukjend: "" };

function kartstatus(node) {
  try {
    const d = JSON.parse(localStorage.getItem(KARTLEGGING) ?? "null");
    const v = d?.status?.[node]?.verdi;
    return v in ETIKETT ? v : "ukjend";
  } catch {
    return "ukjend";
  }
}
const prikk = (v) => `<span class="prikk p-${v}" aria-hidden="true">${TEIKN[v]}</span><span class="sr">${ETIKETT[v]}</span>`;

function lagre() {
  try {
    localStorage.setItem(FRAMGANG, JSON.stringify(framgang));
  } catch {
    /* private mode: progress still shows this visit */
  }
}
function les() {
  try {
    const d = JSON.parse(localStorage.getItem(FRAMGANG) ?? "null");
    if (d && typeof d.fusjon === "object" && typeof d.stor === "object") framgang = { fusjon: d.fusjon, stor: d.stor };
  } catch {
    /* ignore */
  }
}

const temaForNode = (node) => bank.tema.find((t) => t.nodar.includes(node));
const nodenamn = (id) => bank.nodar[id]?.namn ?? id;

function faner(aktiv) {
  const f = (id, namn) => `<a class="fane" href="#${id}"${aktiv === id ? ' aria-current="page"' : ""}>${namn}</a>`;
  return `<nav class="faner" aria-label="Spor">${f("delar", "Delferdigheiter")}${f("store", "Bryt ned oppgåva")}</nav>`;
}

// One multiple-choice task. `svar` maps task id to the chosen alternative index.
function oppgaveHtml(q, svar, { kolonne = false, brei = false } = {}) {
  const valt = svar[q.id];
  const a = valt == null ? null : q.alternativ[valt];
  let melding = "";
  if (a?.rett) melding = `<p class="melding rett">${tekst(q.forklaring)}</p>`;
  else if (a) melding = `<p class="melding feil"><b>Svaret ditt tyder på at du tenkjer:</b> ${tekst(a.misoppfatning)}</p>`;
  return `<div class="kort${brei ? " brei" : ""}">
    <p>${tekst(q.stamme)}</p>
    ${q.tabell ? tabellHtml(q.tabell) : ""}
    ${q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : ""}
    ${valHtml(q.alternativ, valt, `svar:${q.id}`, kolonne)}
    <div aria-live="polite">${melding}</div>
  </div>`;
}

function valHtml(alternativ, valt, handling, kolonne) {
  return `<div class="val${kolonne ? " kolonne" : ""}">${alternativ
    .map((a, i) => {
      const kl = valt === i ? (a.rett ? " rett" : " feil") : "";
      return `<button class="valknapp${kl}" data-h="${handling}:${i}" aria-pressed="${valt === i}">${tekst(a.tekst)}</button>`;
    })
    .join("")}</div>`;
}

function tabellHtml(t) {
  return `<div class="tabellramme"><table><thead><tr>${t.hovud.map((c) => `<th>${tekst(c)}</th>`).join("")}</tr></thead>
    <tbody>${t.rader.map((r) => `<tr>${r.map((c) => `<td>${tekst(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

const erRett = (q, svar) => q.alternativ[svar[q.id]]?.rett === true;

// ---------- overview ----------

function visDelar() {
  vis = null;
  const rader = bank.tema
    .map((t) => {
      const nodar = t.nodar.filter((n) => stegFor(t, n).length);
      return `<h2>${esc(t.namn)}</h2><ul class="liste">${nodar
        .map((n) => {
          const fus = t.fusjon.filter((f) => f.node === n);
          const klart = fus.filter((f) => framgang.fusjon[f.id]).length;
          return `<li><a class="rad" href="#node/${encodeURIComponent(n)}">${prikk(kartstatus(n))}
            <span class="rad-namn">${esc(nodenamn(n))}</span>
            <span class="merkelapp${klart && klart === fus.length ? " ok" : ""}">${klart}/${fus.length}</span></a></li>`;
        })
        .join("")}</ul>`;
    })
    .join("");
  teikn(`<h1>Tren til eksamen</h1>${faner("delar")}${rader}`, true);
}

function visStore() {
  vis = null;
  const rader = bank.tema
    .filter((t) => t.store.length)
    .map(
      (t) => `<h2>${esc(t.namn)}</h2><ul class="liste">${t.store
        .map(
          (s, i) => `<li><a class="rad" href="#stor/${encodeURIComponent(s.id)}">
            <span class="rad-namn">Oppgåve ${i + 1}</span>
            <span class="merkelapp">Del ${s.del}</span>
            ${framgang.stor[s.id] ? '<span class="merkelapp ok">✓<span class="sr"> Løyst</span></span>' : ""}</a></li>`,
        )
        .join("")}</ul>`,
    )
    .join("");
  teikn(`<h1>Tren til eksamen</h1>${faner("store")}${rader}`, true);
}

// ---------- track 1: sub-skills ----------

function opneNode(node, type, aspekt) {
  const tema = temaForNode(node);
  if (!tema) return visDelar();
  const steg = stegFor(tema, node);
  if (!steg.length) return visDelar();
  const status = kartstatus(node);
  vis = { slag: "node", tema, node, steg, i: finnSteg(steg, type ?? startsteg(status), aspekt), svar: {}, kvifor: {}, del: 1, status };
  teiknNode(true);
}

function teiknNode(tilTopp = false) {
  const { tema, node, steg, i } = vis;
  const no = steg[i];
  const typar = [
    ["kontrast", "Kontrast", "Éin ting er ulik"],
    ["generalisering", "Generalisering", "Alt anna er ulikt"],
    ["fusjon", "Fusjon", "Eksamensoppgåve"],
  ].filter(([t]) => steg.some((s) => s.type === t));
  const stegrad = typar
    .map(
      ([t, namn, under], n) =>
        `<button class="stegknapp" data-h="type:${t}"${no.type === t ? ' aria-current="step"' : ""}><small>Steg ${n + 1}</small><b>${namn}</b><small>${under}</small></button>`,
    )
    .join("");
  let innhald = "";
  if (no.type === "kontrast") innhald = kontrastHtml();
  else if (no.type === "generalisering") innhald = generaliseringHtml();
  else innhald = fusjonHtml();
  teikn(
    `<a class="tilbake" href="#delar">← Alle delferdigheiter</a>
    <div class="tren-topp"><div><p class="meta">${esc(tema.namn)}</p><h1>${esc(nodenamn(node))}</h1></div>
      <p class="status-merke">${prikk(vis.status)} ${ETIKETT[vis.status]}</p></div>
    <div class="stegrad">${stegrad}</div>${innhald}`,
    tilTopp,
  );
}

const settFor = (aspekt) => vis.tema.sett.find((s) => s.aspekt === aspekt);

function nesteKnapp() {
  const siste = vis.i >= vis.steg.length - 1;
  if (siste) return `<a class="knapp primar" href="#delar">Ferdig</a>`;
  const neste = vis.steg[vis.i + 1];
  const namn = neste.type === "fusjon" ? "Til eksamensoppgåva" : "Neste steg";
  return `<button class="primar" data-h="neste">${namn}</button>`;
}

function kontrastHtml() {
  const s = settFor(vis.steg[vis.i].aspekt);
  const k = s.kontrast;
  const beggeRette = k.par.every((q) => erRett(q, vis.svar));
  const valt = vis.kvifor[s.aspekt];
  const a = valt == null ? null : k.kvifor.alternativ[valt];
  let kvifor = "";
  if (beggeRette) {
    kvifor = `<div class="panel"><p><b>${tekst(k.kvifor.stamme)}</b></p>
      ${valHtml(k.kvifor.alternativ, valt, `kvifor:${s.aspekt}`, true)}
      <div aria-live="polite">${a && !a.rett ? `<p class="melding feil">${tekst(a.hint)}</p>` : ""}</div>
      ${a?.rett ? `<div class="panel-rad"><span class="melding rett">${tekst(bank_aspekt(s.aspekt))}</span>${nesteKnapp()}</div>` : ""}</div>`;
  }
  return `<p class="leietekst">${tekst(k.leietekst)}</p>
    <div class="kort-rad">${k.par.map((q) => oppgaveHtml(q, vis.svar)).join("")}</div>${kvifor}`;
}

const bank_aspekt = (id) => vis.tema.aspekt.find((a) => a.id === id)?.tekst ?? "";

function generaliseringHtml() {
  const s = settFor(vis.steg[vis.i].aspekt);
  const g = s.generalisering;
  const alle = g.oppgaver.every((q) => erRett(q, vis.svar));
  return `<p class="leietekst">${tekst(g.leietekst)}</p>
    <div class="kort-rad">${g.oppgaver.map((q) => oppgaveHtml(q, vis.svar)).join("")}</div>
    ${alle ? `<div class="panel"><div class="panel-rad"><span class="melding rett">${tekst(bank_aspekt(s.aspekt))}</span>${nesteKnapp()}</div></div>` : ""}`;
}

function fusjonHtml() {
  const alle = vis.tema.fusjon.filter((f) => f.node === vis.node);
  const delar = [1, 2].filter((d) => alle.some((f) => f.del === d));
  if (!delar.includes(vis.del)) vis.del = delar[0];
  const q = alle.find((f) => f.del === vis.del);
  const valt = vis.svar[q.id];
  const a = valt == null ? null : q.alternativ[valt];
  const delval = delar
    .map((d) => `<button class="delknapp" data-h="del:${d}" aria-pressed="${vis.del === d}">Del ${d}</button>`)
    .join("");
  const hjelp = vis.del === 1 ? "Utan hjelpemiddel" : "Kalkulator, notat og bøker";
  let etter = "";
  if (a && !a.rett && a.aspekt) etter = `<div class="panel"><div class="panel-rad"><span>Tren på akkurat dette.</span><button class="sekundar" data-h="kontrast:${a.aspekt}">Sjå kontrastparet</button></div></div>`;
  if (a?.rett) etter = `<div class="panel"><div class="panel-rad"><span class="melding rett">Rett. Dette er eksamensnivå.</span><a class="knapp primar" href="#delar">Fleire delferdigheiter</a></div></div>`;
  const sjekk = q.sjekkliste
    ? `<div class="panel"><p><b>Dette skal stå på papiret</b></p><ul class="sjekkliste">${q.sjekkliste
        .map((p) => `<li><label><input type="checkbox"><span>${tekst(p)}</span></label></li>`)
        .join("")}</ul></div>`
    : "";
  return `<div class="delval">${delval}<span class="meta">${hjelp}</span></div>
    ${oppgaveHtml(q, vis.svar, { brei: true })}${a?.rett ? sjekk : ""}${etter}`;
}

// ---------- track 2: breaking down a large task ----------

const GREP = [
  { key: "sporsmal", tittel: "Kva blir det spurt om?" },
  { key: "fakta", tittel: "Kva treng du? Trykk i teksten." },
  { key: "greia", tittel: "Kva handlar oppgåva om?" },
  { key: "plan", tittel: "Kva plan passar?" },
  { key: "svar", tittel: "Rekn ut. Kva blir svaret?" },
];

function opneStor(id) {
  const tema = bank.tema.find((t) => t.store.some((s) => s.id === id));
  if (!tema) return visStore();
  vis = { slag: "stor", tema, oppg: tema.store.find((s) => s.id === id), g: 0, val: {}, fakta: new Set() };
  teiknStor(true);
}

function teiknStor(tilTopp = false) {
  const { oppg, g } = vis;
  const grep = GREP[g];
  const fv = faktaVurdering(oppg.tekst, vis.fakta);
  const tekstHtml = oppg.tekst
    .map((seg, i) => {
      const t = tekst(seg.t);
      if (seg.rolle === "sporsmal") return g > 0 || vis.val.sporsmalRett ? `<span class="seg-spm">${t}</span>` : t;
      if (seg.rolle === "fakta" || seg.rolle === "stoy") {
        if (g === 1 && !fv.ferdig) return `<button class="seg-knapp" data-h="seg:${i}" aria-pressed="${vis.fakta.has(i)}">${t}</button>`;
        if (g >= 1) return seg.rolle === "fakta" ? `<span class="seg-valt">${t}</span>` : `<span class="seg-stoy">${t}</span>`;
      }
      return t;
    })
    .join("");

  let alternativ = [];
  let rett = false;
  let melding = "";
  if (grep.key === "fakta") {
    rett = fv.ferdig;
    if (rett) melding = `<p class="melding rett">Ja. Resten er støy.</p>`;
    else if (fv.stoy) melding = `<p class="melding feil">Noko av det du har valt, treng du ikkje.</p>`;
  } else {
    alternativ = grep.key === "svar" ? oppg.svar.alternativ : oppg.grep[grep.key];
    const valt = vis.val[grep.key];
    const a = valt == null ? null : alternativ[valt];
    rett = a?.rett === true;
    if (rett) melding = `<p class="melding rett">${grep.key === "svar" ? tekst(oppg.svar.forklaring) : "Ja."}</p>`;
    else if (a) melding = `<p class="melding feil">${grep.key === "svar" ? `<b>Svaret ditt tyder på at du tenkjer:</b> ${tekst(a.misoppfatning)}` : tekst(a.hint)}</p>`;
    if (a && !a.rett && a.aspekt) melding += `<p><button class="sekundar" data-h="kontrast:${a.aspekt}">Tren på delferdigheita</button></p>`;
  }
  const framdrift = GREP.map((_, i) => `<span class="${i < g || (i === g && rett) ? "ferdig" : i === g ? "no" : ""}"></span>`).join("");
  const hjelp = oppg.del === 1 ? "Del 1 · utan hjelpemiddel" : "Del 2 · med kalkulator";
  let vidare = "";
  if (rett && g < GREP.length - 1) vidare = `<div><button class="primar" data-h="vidare">Vidare</button></div>`;
  if (rett && g === GREP.length - 1) vidare = `<div><a class="knapp primar" href="#store">Fleire oppgåver</a></div>`;

  teikn(
    `<div class="stor"><a class="tilbake" href="#store">← Alle oppgåver</a>
    <div class="tren-topp"><h1>${hjelp}</h1>
      <div class="framdrift" role="img" aria-label="Grep ${g + 1} av ${GREP.length}">${framdrift}</div></div>
    <p class="oppgavetekst">${tekstHtml}</p>
    <section class="panel">
      <p><span class="grep-nr">${g < 4 ? `Grep ${g + 1} av 4` : "No er du klar"}</span></p>
      <h2 class="grep-tittel">${grep.tittel}</h2>
      ${alternativ.length ? valHtml(alternativ, vis.val[grep.key], `grep:${grep.key}`, grep.key === "plan") : ""}
      <div aria-live="polite">${melding}</div>${vidare}
    </section></div>`,
    tilTopp,
  );
}

// ---------- events and routing ----------

app.addEventListener("click", (e) => {
  const knapp = e.target.closest("[data-h]");
  if (!knapp || !vis) return;
  const [h, a, b] = knapp.dataset.h.split(":");
  if (h === "kontrast") {
    const node = nodeForAspekt(vis.tema, a);
    if (!node) return;
    const hash = `#node/${encodeURIComponent(node)}/kontrast/${a}`;
    if (location.hash === hash) route();
    else location.hash = hash;
    return;
  }
  if (vis.slag === "node") {
    if (h === "svar") {
      vis.svar[a] = Number(b);
      const fus = vis.tema.fusjon.find((f) => f.id === a);
      if (fus && erRett(fus, vis.svar)) {
        framgang.fusjon[a] = true;
        lagre();
      }
    } else if (h === "kvifor") vis.kvifor[a] = Number(b);
    else if (h === "type") vis.i = finnSteg(vis.steg, a);
    else if (h === "neste") vis.i = Math.min(vis.i + 1, vis.steg.length - 1);
    else if (h === "del") vis.del = Number(a);
    teiknNode(h === "type" || h === "neste");
  } else {
    if (h === "grep") {
      vis.val[a] = Number(b);
      if (a === "sporsmal") vis.val.sporsmalRett = vis.oppg.grep.sporsmal[Number(b)]?.rett === true;
      if (a === "svar" && vis.oppg.svar.alternativ[Number(b)]?.rett) {
        framgang.stor[vis.oppg.id] = true;
        lagre();
      }
    } else if (h === "seg") {
      const i = Number(a);
      vis.fakta.has(i) ? vis.fakta.delete(i) : vis.fakta.add(i);
    } else if (h === "vidare") vis.g += 1;
    teiknStor(h === "vidare");
  }
});

// Node ids contain a slash ("2P/prosentpoeng") and are URL-encoded: #node/<id>[/type[/aspekt]].
function route() {
  const [slag, id, type, aspekt] = location.hash.slice(1).split("/").map((d) => (d ? decodeURIComponent(d) : undefined));
  if (slag === "node" && id) opneNode(id, type, aspekt);
  else if (slag === "stor" && id) opneStor(id);
  else if (slag === "store") visStore();
  else visDelar();
}

fetch("data/trening.json")
  .then((r) => r.json())
  .then((b) => {
    bank = b;
    les();
    window.addEventListener("hashchange", route);
    route();
  })
  .catch(() => {
    app.innerHTML = `<h1>Noko gjekk gale</h1><p>Fann ikkje innhaldet. Last sida på nytt.</p>`;
  });
