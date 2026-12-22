import { figurSvg } from "./figur.js";
import { startsteg, stegFor, finnSteg, nodeForAspekt, faktaVurdering, nodeFerdig, forslag, synleg, ovingsmerke, del1sett, del1resultat, sjekkTal, merkNytt, nokPaaRad } from "./trening.js";

const KARTLEGGING = "kartleggar-2P-status"; // written by the mapper, read-only here
const FRAMGANG = "trening-2P-framgang";
const app = document.getElementById("app");

let bank;
// node: practice marks the map reads, node -> { v: "paveg" | "ovd", tid }
// del1: a whole Del 1, { aktiv: { ids, svar, i, start } | null, sett: [ids met before], sist: { rette, total } | null }
let framgang = { fusjon: {}, stor: {}, node: {}, sist: null, del1: { aktiv: null, sett: [], sist: null } };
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

const ETIKETT = { heilt: "Kan", ovd: "Øvd", truleg: "Truleg", delvis: "På veg", ikkje: "Ikkje enno", ukjend: "Ikkje kartlagt" };
const TEIKN = { heilt: "✓", ovd: "✓", truleg: "✓", delvis: "~", ikkje: "", ukjend: "" };
// Decoration only, hidden from screen readers. Same idea as in app.js.
const EMOJI = { ferdig: "🎉", tid: "⏱" };
const emo = (k) => (EMOJI[k] ? `<span class="emo" aria-hidden="true">${EMOJI[k]}</span>` : "");

function kartdata() {
  try {
    return JSON.parse(localStorage.getItem(KARTLEGGING) ?? "null")?.status ?? {};
  } catch {
    return {};
  }
}
function kartstatus(node) {
  const v = kartdata()[node]?.verdi;
  return v in ETIKETT ? v : "ukjend";
}
// What is shown: the mapping result, lifted by practice done here after it.
function visstatus(node) {
  const v = synleg(kartdata()[node], framgang.node[node]);
  return v in ETIKETT ? v : "ukjend";
}
// Update the practice mark for the open node. Returns true when it changed.
function merkOving(naaddFusjon = false) {
  const ny = ovingsmerke(vis.tema, vis.node, framgang, naaddFusjon);
  if (!ny || framgang.node[vis.node]?.v === ny) return false;
  framgang.node[vis.node] = { v: ny, tid: Date.now() };
  return true;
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
    if (d && typeof d.fusjon === "object" && typeof d.stor === "object")
      framgang = { fusjon: d.fusjon, stor: d.stor, node: d.node && typeof d.node === "object" ? d.node : {}, sist: typeof d.sist === "string" ? d.sist : null,
        del1: { aktiv: d.del1?.aktiv?.ids?.length ? d.del1.aktiv : null, sett: Array.isArray(d.del1?.sett) ? d.del1.sett : [], sist: d.del1?.sist ?? null } };
  } catch {
    /* ignore */
  }
}

const temaForNode = (node) => bank.tema.find((t) => t.nodar.includes(node));
const nodenamn = (id) => bank.nodar[id]?.namn ?? id;

const temaHash = (tema, spor = "delar") => `#tema/${encodeURIComponent(tema.id)}${spor === "store" ? "/store" : ""}`;

function faner(tema, aktiv) {
  const f = (id, namn) => `<a class="fane" href="${temaHash(tema, id)}"${aktiv === id ? ' aria-current="page"' : ""}>${namn}</a>`;
  return `<nav class="faner" aria-label="Spor">${f("delar", "Delferdigheiter")}${tema.store.length ? f("store", "Bryt ned oppgåva") : ""}</nav>`;
}

// One multiple-choice task. `svar` maps task id to the chosen alternative index.
function oppgaveHtml(q, svar, { kolonne = false, brei = false, tal = null, stamme = null, over = null } = {}) {
  const valt = svar[q.id];
  const a = valt == null ? null : q.alternativ[valt];
  let melding = "";
  if (a?.rett) melding = `<p class="melding rett">${tekst(q.forklaring)}</p>`;
  else if (a) melding = `<p class="melding feil"><b>Vanleg felle:</b> ${tekst(a.misoppfatning)} Prøv ein gong til.</p>`;
  else if (tal?.melding) melding = `<p class="melding feil">${tal.melding}</p>`;
  if (tal?.feil >= 2 && !a?.rett) melding += `<p><button class="sekundar" data-h="visalt:${q.id}">Vis alternativa</button></p>`;
  return `<div class="kort${brei ? " brei" : ""}">
    ${over ? `<p class="grep-nr">${over}</p>` : ""}
    <p>${stamme ?? tekst(q.stamme)}</p>
    ${q.tabell ? tabellHtml(q.tabell) : ""}
    ${figurSvg(q.figur)}
    ${q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : ""}
    ${tal ? talHtml(q, tal.verdiar, { laast: a?.rett === true, sjekk: true }) : valHtml(q.alternativ, valt, `svar:${q.id}`, kolonne)}
    <div aria-live="polite">${melding}</div>
  </div>`;
}

// Plain text of a unit like "$\\text{m}^2$" for a screen reader label.
const reintekst = (s) => String(s ?? "").replace(/\\text\{([^}]*)\}/g, "$1").replace(/\\pi/g, "pi").replace(/\\%/g, "%").replace(/[$\\{}^]/g, "").replace(/\s+/g, " ").trim();

// Fields for a number answer. With `sjekk` the form has its own button; else Enter moves on (a whole Del 1).
function talHtml(q, verdiar = [], { laast = false, sjekk = false } = {}) {
  const felt = q.tal.felt
    .map((f, i) => {
      const namn = [f.etikett, reintekst(f.fore)].filter(Boolean).join(" ") || "Svaret ditt";
      return `<label class="talfelt">${f.etikett ? `<span class="tal-etikett">${tekst(f.etikett)}</span>` : ""}${f.fore ? `<span>${tekst(f.fore)}</span>` : ""}
        <input class="talinn" name="t${i}" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(verdiar[i] ?? "")}"
          aria-label="${esc(namn)}${f.etter ? ` i ${esc(reintekst(f.etter))}` : ""}"${laast ? " disabled" : ""}>${f.etter ? `<span>${tekst(f.etter)}</span>` : ""}</label>`;
    })
    .join("");
  return `<form class="talsvar" data-tal="${q.id}" novalidate>${felt}${sjekk && !laast ? `<button class="primar" type="submit">Sjekk</button>` : ""}</form>`;
}

function valHtml(alternativ, valt, handling, kolonne, noytral = false) {
  return `<div class="val${kolonne ? " kolonne" : ""}">${alternativ
    .map((a, i) => {
      const kl = valt !== i ? "" : noytral ? " valt" : a.rett ? " rett" : " feil";
      return `<button class="valknapp${kl}" data-h="${handling}:${i}" aria-pressed="${valt === i}">${tekst(a.tekst)}</button>`;
    })
    .join("")}</div>`;
}

function tabellHtml(t) {
  return `<div class="tabellramme"><table><thead><tr>${t.hovud.map((c) => `<th>${tekst(c)}</th>`).join("")}</tr></thead>
    <tbody>${t.rader.map((r) => `<tr>${r.map((c) => `<td>${tekst(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

const erRett = (q, svar) => q.alternativ[svar[q.id]]?.rett === true;

// ---------- start page and topic pages ----------

// Plain words for the pupil. The terms from variation theory stay in the code and the authoring guide.
const stegnamn = { kontrast: "Ca. 5 min · éi oppgåve om gongen", generalisering: "Ca. 5 min · fleire av same slag", fusjon: "Eksamensoppgåve" };

function visStart() {
  vis = null;
  const harKart = Object.keys(kartdata()).length > 0;
  const kort = forslag(bank, kartstatus, framgang)
    .map((f, i) => {
      const tema = bank.tema.find((t) => t.id === f.tema);
      const go = `<span class="neste-go${i === 0 ? " primar" : ""}">${i === 0 ? "Start" : "Opne"}</span>`;
      if (f.slag === "stor")
        return `<li><a class="neste${i === 0 ? " hovud" : ""}" href="#stor/${encodeURIComponent(f.id)}"><span class="prikk p-ukjend" aria-hidden="true"></span>
          <span class="neste-tekst"><b>Bryt ned ei oppgåve</b><small>${esc(tema.namn)} · Del ${f.del}</small></span>${go}</a></li>`;
      const held = f.node === framgang.sist ? "Hald fram" : stegnamn[startsteg(f.verdi)];
      return `<li><a class="neste${i === 0 ? " hovud" : ""}" href="#node/${encodeURIComponent(f.node)}">${prikk(visstatus(f.node))}
        <span class="neste-tekst"><b>${esc(nodenamn(f.node))}</b><small>${esc(tema.namn)} · ${held}</small></span>${go}</a></li>`;
    })
    .join("");
  const temakort = bank.tema
    .map((t) => {
      const nodar = t.nodar.filter((n) => stegFor(t, n).length);
      const klart = nodar.filter((n) => nodeFerdig(t, n, framgang)).length;
      // Only progress is coloured: done is green, on the way is yellow, the rest is neutral.
      const strek = nodar.map((n) => `<i class="s-${nodeFerdig(t, n, framgang) ? "ferdig" : visstatus(n)}"></i>`).join("");
      return `<li><a class="temakort" href="${temaHash(t)}"><b>${esc(t.namn)}</b>
        <span class="temastrek" aria-hidden="true">${strek}</span>
        <span class="meta">${klart ? `${klart}/${nodar.length}<span class="sr"> delferdigheiter ferdige</span>` : "Ikkje starta"}</span></a></li>`;
    })
    .join("");
  teikn(
    `<h1>Tren til eksamen</h1>
    <p class="leie">${harKart ? "Eitt steg om gongen. Start med det øvste." : `Vil du ha forslag som passar deg? <a href="./">Sjekk kvar du står</a> (5 min).`}</p>
    ${kort ? `<h2 class="sr">Neste for deg</h2><ul class="liste">${kort}</ul>` : `<p class="melding rett">Du har gjort alt som ligg her no.</p>`}
    <h2>Heil Del 1</h2>
    <ul class="liste"><li><a class="neste" href="#del1"><span class="neste-tekst"><b>Prøv ein heil Del 1</b>
      <small>${framgang.del1.aktiv ? "Du er i gang. Hald fram." : "12 oppgåver utan hjelpemiddel"}</small></span><span class="neste-go">${framgang.del1.aktiv ? "Hald fram" : "Opne"}</span></a></li></ul>
    <h2>Alle tema</h2><ul class="temarutenett">${temakort}</ul>`,
    true,
  );
}

function visTema(id, spor) {
  vis = null;
  const t = bank.tema.find((x) => x.id === id);
  if (!t) return visStart();
  let rader;
  if (spor === "store" && t.store.length) {
    rader = t.store
      .map(
        (s, i) => `<li><a class="rad" href="#stor/${encodeURIComponent(s.id)}">
          <span class="rad-namn">Oppgåve ${i + 1}</span>
          <span class="merkelapp">Del ${s.del}</span>
          ${framgang.stor[s.id] ? '<span class="merkelapp ok">✓<span class="sr"> Løyst</span></span>' : ""}</a></li>`,
      )
      .join("");
  } else {
    spor = "delar";
    rader = t.nodar
      .filter((n) => stegFor(t, n).length)
      .map((n) => {
        const fus = t.fusjon.filter((f) => f.node === n);
        const klart = fus.filter((f) => framgang.fusjon[f.id]).length;
        return `<li><a class="rad" href="#node/${encodeURIComponent(n)}">${prikk(visstatus(n))}
          <span class="rad-namn">${esc(nodenamn(n))}</span>
          ${klart ? `<span class="merkelapp${klart === fus.length ? " ok" : ""}">${klart}/${fus.length}</span>` : ""}</a></li>`;
      })
      .join("");
  }
  // Not mapped yet: offer the short check first, so training starts at the right place.
  const sjekk = t.nodar.some((n) => kartstatus(n) !== "ukjend")
    ? ""
    : `<p class="leie">Usikker på kvar du står? <a href="./#kartlegg/${encodeURIComponent(t.id)}">Sjekk med nokre spørsmål</a> (5 min).</p>`;
  teikn(`<a class="tilbake" href="#">← Oversikt</a><h1>${esc(t.namn)}</h1>${sjekk}${faner(t, spor)}<ul class="liste">${rader}</ul>`, true);
}

// ---------- track 1: sub-skills ----------

function opneNode(node, type, aspekt) {
  const tema = temaForNode(node);
  if (!tema) return visStart();
  const steg = stegFor(tema, node);
  if (!steg.length) return visStart();
  const status = kartstatus(node);
  vis = { slag: "node", tema, node, steg, i: finnSteg(steg, type ?? startsteg(status), aspekt), svar: {}, kvifor: {}, pos: {}, forste: {}, del: 1, status, fraa: visstatus(node) };
  framgang.sist = node;
  lagre();
  teiknNode(true);
}

function teiknNode(tilTopp = false) {
  const { tema, node, steg, i } = vis;
  const no = steg[i];
  const typar = [
    ["kontrast", "Sjå skilnaden", "Éin ting er ulik"],
    ["generalisering", "Prøv fleire", "Alt anna er ulikt"],
    ["fusjon", "Eksamen", "Som på eksamen"],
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
    `<a class="tilbake" href="${temaHash(tema)}">← ${esc(tema.namn)}</a>
    <div class="tren-topp"><div><p class="meta">${esc(tema.namn)}</p><h1>${esc(nodenamn(node))}</h1></div>
      <p class="status-merke">${prikk(visstatus(node))} ${ETIKETT[visstatus(node)]}</p></div>
    <div class="stegrad">${stegrad}</div>${innhald}`,
    tilTopp,
  );
}

const settFor = (aspekt) => vis.tema.sett.find((s) => s.aspekt === aspekt);

function nesteKnapp() {
  const siste = vis.i >= vis.steg.length - 1;
  if (siste) return `<a class="knapp primar" href="#">Ferdig</a>`;
  const neste = vis.steg[vis.i + 1];
  const namn = neste.type === "fusjon" ? "Til eksamensoppgåva" : "Neste steg";
  return `<button class="primar" data-h="neste">${namn}</button>`;
}

// One task at a time. Position inside the current step (which task of the pair or set is on screen).
const plass = () => vis.pos[vis.i] ?? 0;

function prikkar(n, no, ferdig) {
  const p = Array.from({ length: n }, (_, k) => `<span class="${k < no || (k === no && ferdig) ? "ferdig" : k === no ? "no" : ""}"></span>`).join("");
  return `<div class="framdrift" role="img" aria-label="Del ${Math.min(no + 1, n)} av ${n}">${p}</div>`;
}

// A solved task shrunk to one line, so the contrast stays in sight without a second task to read.
function sporHtml(q, open = false) {
  const rett = q.alternativ.find((x) => x.rett);
  const ekstra = `${q.tabell ? tabellHtml(q.tabell) : ""}${figurSvg(q.figur)}${q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : ""}`;
  const linje = `<span class="spor-tekst">${tekst(q.stamme)}</span><b class="spor-svar">${tekst(rett.tekst)} ✓</b>`;
  return ekstra ? `<details class="spor"${open ? " open" : ""}><summary>${linje}</summary>${ekstra}</details>` : `<div class="spor">${linje}</div>`;
}

const framover = (namn = "Neste") => `<button class="primar" data-h="framover">${namn}</button>`;

function kontrastHtml() {
  const s = settFor(vis.steg[vis.i].aspekt);
  const k = s.kontrast;
  const n = Math.min(plass(), k.par.length);
  const loyste = k.par.slice(0, n);
  // Same wording but another table, figure or code: keep the solved one open, so the pupil can compare.
  const anna = n > 0 && n < k.par.length && k.par[n - 1].stamme === k.par[n].stamme
    ? [["tabell", "Tabellen er ny"], ["figur", "Figuren er ny"], ["kode", "Koden er ny"]].find(([f]) => k.par[n][f])?.[1] : null;
  const spor = loyste.length ? `<p class="grep-nr">Du løyste nett</p>${loyste.map((q) => sporHtml(q, Boolean(anna))).join("")}` : "";
  if (n < k.par.length) {
    const q = k.par[n];
    const deler = n > 0 ? merkNytt(k.par[n - 1].stamme, q.stamme) : null;
    const merkt = deler?.some((d) => d.ny);
    const stamme = deler ? deler.map((d) => (d.ny ? `<mark class="nytt">${tekst(d.t)}</mark>` : tekst(d.t))).join("") : null;
    return `${spor}${n > 0 ? `<p class="leietekst">${tekst(k.leietekst)}</p>` : ""}
      ${oppgaveHtml(q, vis.svar, { brei: true, stamme, over: merkt ? "Dette er bytt" : anna })}
      <div class="steg-fot">${prikkar(k.par.length + 1, n, erRett(q, vis.svar))}${erRett(q, vis.svar) ? framover() : ""}</div>`;
  }
  const valt = vis.kvifor[s.aspekt];
  const a = valt == null ? null : k.kvifor.alternativ[valt];
  return `${spor}<div class="kort brei"><p><b>${tekst(k.kvifor.stamme)}</b></p>
      ${valHtml(k.kvifor.alternativ, valt, `kvifor:${s.aspekt}`, true)}
      <div aria-live="polite">${a && !a.rett ? `<p class="melding feil">${tekst(a.hint)}</p>` : ""}${a?.rett ? `<p class="melding rett">${tekst(bank_aspekt(s.aspekt))}</p>` : ""}</div></div>
    <div class="steg-fot">${prikkar(k.par.length + 1, k.par.length, a?.rett)}${a?.rett ? nesteKnapp() : ""}</div>`;
}

const bank_aspekt = (id) => vis.tema.aspekt.find((a) => a.id === id)?.tekst ?? "";

function generaliseringHtml() {
  const s = settFor(vis.steg[vis.i].aspekt);
  const g = s.generalisering;
  const n = Math.min(plass(), g.oppgaver.length - 1);
  const q = g.oppgaver[n];
  const rett = erRett(q, vis.svar);
  const ferdig = rett && nokPaaRad(g.oppgaver.map((o) => o.id), vis.forste, n);
  return `<p class="leietekst">${tekst(g.leietekst)}</p>
    ${oppgaveHtml(q, vis.svar, { brei: true })}
    ${ferdig ? `<p class="melding rett">${tekst(bank_aspekt(s.aspekt))}</p>` : ""}
    <div class="steg-fot">${prikkar(g.oppgaver.length, ferdig ? g.oppgaver.length : n, rett)}${ferdig ? nesteKnapp() : rett ? framover("Ei til") : ""}</div>`;
}

function fusjonHtml() {
  const alle = vis.tema.fusjon.filter((f) => f.node === vis.node);
  const delar = [1, 2].filter((d) => alle.some((f) => f.del === d));
  if (!delar.includes(vis.del)) vis.del = delar[0];
  // Several tasks per part: show the one picked, else the first the pupil has not solved yet.
  const iDel = alle.filter((f) => f.del === vis.del);
  const q = iDel.find((f) => f.id === vis.fusjonId) ?? iDel.find((f) => !framgang.fusjon[f.id]) ?? iDel[0];
  vis.fusjonId = q.id;
  const valt = vis.svar[q.id];
  const a = valt == null ? null : q.alternativ[valt];
  const delval = delar
    .map((d) => `<button class="delknapp" data-h="del:${d}" aria-pressed="${vis.del === d}">Del ${d}</button>`)
    .join("");
  const hjelp = vis.del === 1 ? "Utan hjelpemiddel" : "Kalkulator, notat og bøker";
  let etter = "";
  if (a && !a.rett && a.aspekt) etter = `<div class="panel"><div class="panel-rad"><span>Tren på akkurat dette.</span><button class="sekundar" data-h="kontrast:${a.aspekt}">Sjå skilnaden</button></div></div>`;
  if (a?.rett) {
    const att = alle.find((f) => !framgang.fusjon[f.id]);
    const no = visstatus(vis.node);
    // The small win: the status moved because of the pupil's own work.
    const flytta = !att && no === "ovd" && vis.fraa !== "ovd" && vis.fraa !== "heilt";
    const ros = flytta
      ? `<span class="melding rett">${emo("ferdig")} ${esc(nodenamn(vis.node))}: frå ${ETIKETT[vis.fraa]} til <span class="prikk p-ovd" aria-hidden="true">✓</span> Øvd</span>`
      : `<span class="melding rett">Rett. Dette er eksamensnivå.</span>`;
    const vidare = att
      ? `<button class="primar" data-h="fusjon:${att.id}">${att.del === q.del ? "Ei til" : `Prøv Del ${att.del}`}</button>`
      : `<span class="panel-knappar"><a class="knapp sekundar" href="./">Sjå kartet</a><a class="knapp primar" href="#">Vidare</a></span>`;
    etter = `<div class="panel"><div class="panel-rad">${ros}${vidare}</div></div>`;
  }
  const sjekk = q.sjekkliste
    ? `<div class="panel"><p><b>Dette skal stå på papiret</b></p><ul class="sjekkliste">${q.sjekkliste
        .map((p) => `<li><label><input type="checkbox"><span>${tekst(p)}</span></label></li>`)
        .join("")}</ul></div>`
    : "";
  const tal = q.tal && !vis.visAlt?.[q.id] ? { verdiar: vis.talverdi?.[q.id], melding: vis.talmelding?.[q.id], feil: vis.talfeil?.[q.id] ?? 0 } : null;
  return `<div class="delval">${delval}<span class="meta">${hjelp}</span></div>
    ${oppgaveHtml(q, vis.svar, { brei: true, tal })}${a?.rett ? sjekk : ""}${etter}`;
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
  if (!tema) return visStart();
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
    else if (a) melding = `<p class="melding feil">${grep.key === "svar" ? `<b>Vanleg felle:</b> ${tekst(a.misoppfatning)} Prøv ein gong til.` : tekst(a.hint)}</p>`;
    if (a && !a.rett && a.aspekt) melding += `<p><button class="sekundar" data-h="kontrast:${a.aspekt}">Tren på delferdigheita</button></p>`;
  }
  const framdrift = GREP.map((_, i) => `<span class="${i < g || (i === g && rett) ? "ferdig" : i === g ? "no" : ""}"></span>`).join("");
  const hjelp = oppg.del === 1 ? "Del 1 · utan hjelpemiddel" : "Del 2 · med kalkulator";
  let vidare = "";
  if (rett && g < GREP.length - 1) vidare = `<div><button class="primar" data-h="vidare">Vidare</button></div>`;
  if (rett && g === GREP.length - 1) vidare = `<div><a class="knapp primar" href="#">Vidare</a></div>`;

  teikn(
    `<div class="stor"><a class="tilbake" href="${temaHash(vis.tema, "store")}">← ${esc(vis.tema.namn)}</a>
    <div class="tren-topp"><h1>${hjelp}</h1>
      <div class="framdrift" role="img" aria-label="Grep ${g + 1} av ${GREP.length}">${framdrift}</div></div>
    <p class="oppgavetekst">${tekstHtml}</p>
    ${figurSvg(oppg.figur)}
    <section class="panel">
      <p><span class="grep-nr">${g < 4 ? `Grep ${g + 1} av 4` : "No er du klar"}</span></p>
      <h2 class="grep-tittel">${grep.tittel}</h2>
      ${alternativ.length ? valHtml(alternativ, vis.val[grep.key], `grep:${grep.key}`, grep.key === "plan") : ""}
      <div aria-live="polite">${melding}</div>${vidare}
    </section></div>`,
    tilTopp,
  );
}

// ---------- a whole Del 1 ----------

const fusjonFor = (id) => bank.tema.flatMap((t) => t.fusjon).find((f) => f.id === id);

function opneDel1() {
  const a = framgang.del1.aktiv;
  if (a && a.ids.every(fusjonFor)) {
    vis = { slag: "del1", fase: "prov", spor: false };
    return teiknDel1(true);
  }
  framgang.del1.aktiv = null;
  vis = { slag: "del1", fase: "intro" };
  teiknDel1(true);
}

function minutt(start) {
  return Math.max(0, Math.round((Date.now() - start) / 60000));
}

function teiknDel1(tilTopp = false) {
  const topp = `<a class="tilbake" href="#">← Oversikt</a>`;
  if (vis.fase === "intro") {
    const sist = framgang.del1.sist;
    return teikn(
      `<div class="stor">${topp}<h1>Heil Del 1</h1>
      <p class="leie">Utan hjelpemiddel. Du får svara til slutt.</p>
      <div class="panel-knappar"><button class="primar" data-h="start:12">Start: 12 oppgåver</button>
        <button class="sekundar" data-h="start:6">Kort: 6 oppgåver</button></div>
      ${sist ? `<p class="meta del1-sist">Sist: ${sist.rette} av ${sist.total} rette</p>` : ""}</div>`,
      tilTopp,
    );
  }
  const a = framgang.del1.aktiv;
  if (vis.fase === "prov") {
    const q = fusjonFor(a.ids[a.i]);
    const utan = a.ids.filter((id) => a.svar[id] == null).length;
    const prikkar = a.ids
      .map((id, i) => `<button class="nr${a.svar[id] != null ? " svart" : ""}" data-h="ga:${i}"${i === a.i ? ' aria-current="step"' : ""}><span class="sr">Oppgåve </span>${i + 1}<span class="sr">${a.svar[id] != null ? ", svart" : ""}</span></button>`)
      .join("");
    const siste = a.i === a.ids.length - 1;
    const lever = vis.spor
      ? `<div class="panel" aria-live="polite"><div class="panel-rad"><span>${utan} utan svar. Vil du levere likevel?</span>
          <span class="panel-knappar"><button class="sekundar" data-h="angre">Nei, hald fram</button><button class="primar" data-h="lever:ja">Lever</button></span></div></div>`
      : "";
    return teikn(
      `<div class="stor">${topp}
      <div class="tren-topp"><h1>Oppgåve ${a.i + 1} av ${a.ids.length}</h1>
        <button class="sekundar del1-tid" data-h="tid" aria-pressed="${vis.tid === true}">${vis.tid ? `${emo("tid")} ${minutt(a.start)} min` : "Vis tid"}</button></div>
      <nav class="nr-rad" aria-label="Oppgåver">${prikkar}</nav>
      <div class="kort">
        <p>${tekst(q.stamme)}</p>
        ${q.tabell ? tabellHtml(q.tabell) : ""}
        ${figurSvg(q.figur)}
        ${q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : ""}
        ${q.tal ? talHtml(q, a.tal?.[q.id]) : valHtml(q.alternativ, a.svar[q.id], `vel:${q.id}`, false, true)}
      </div>
      <div class="panel-rad del1-nav"><button class="sekundar" data-h="ga:${a.i - 1}"${a.i === 0 ? " disabled" : ""}>Førre</button>
        ${siste ? `<button class="primar" data-h="lever">Lever</button>` : `<span class="panel-knappar"><button class="sekundar" data-h="lever">Lever</button><button class="primar" data-h="ga:${a.i + 1}">Neste</button></span>`}</div>
      ${lever}</div>`,
      tilTopp,
    );
  }
  // result
  const r = vis.resultat;
  const rader = r.perTema
    .map((t) => `<li class="rad"><span class="rad-namn">${esc(t.namn)}</span><span class="merkelapp${t.rette === t.total ? " ok" : ""}">${t.rette}/${t.total}</span></li>`)
    .join("");
  const feil = r.feil
    .map((q) => {
      const valt = vis.svar[q.id];
      const alt = valt == null ? null : q.alternativ[valt];
      const rett = q.alternativ.find((x) => x.rett);
      const skrive = vis.tal?.[q.id];
      const svarte = alt
        ? `<b>Du svarte:</b> ${tekst(alt.tekst)}<br><b>Vanleg felle:</b> ${tekst(alt.misoppfatning)}`
        : skrive?.some((x) => String(x ?? "").trim())
          ? `<b>Du svarte:</b> ${q.tal.felt.map((f, i) => `${f.etikett ? `${tekst(f.etikett)} ` : ""}${tekst(f.fore)} ${esc(skrive[i] ?? "")} ${tekst(f.etter)}`).join(", ")}`
          : "Du svarte ikkje.";
      const ovLenkje = `#node/${encodeURIComponent(q.node)}/kontrast${alt?.aspekt ? `/${alt.aspekt}` : ""}`;
      return `<li><details class="kort"><summary>${esc(nodenamn(q.node))}</summary>
        <p>${tekst(q.stamme)}</p>${q.tabell ? tabellHtml(q.tabell) : ""}${figurSvg(q.figur)}
        ${q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : ""}
        <p class="melding feil">${svarte}</p>
        <p class="melding rett"><b>Rett svar:</b> ${tekst(rett.tekst)}<br>${tekst(q.forklaring)}</p>
        <p><a class="knapp sekundar" href="${ovLenkje}">Tren på dette</a></p></details></li>`;
    })
    .join("");
  teikn(
    `<div class="stor">${topp}<h1>${r.rette} av ${r.total} rette ${r.rette === r.total ? emo("ferdig") : ""}</h1>
    <ul class="liste del1-nav">${rader}</ul>
    ${feil ? `<h2>Sjå på desse</h2><ul class="liste">${feil}</ul>` : `<p class="melding rett">Alt rett. Dette er eksamensnivå.</p>`}
    <div class="panel-knappar del1-nav"><button class="primar" data-h="nytt">Nytt sett</button><a class="knapp sekundar" href="#">Til oversikta</a></div></div>`,
    tilTopp,
  );
}

function del1Klikk(h, a, b) {
  const d = framgang.del1;
  if (h === "start") {
    const ids = del1sett(bank, framgang, Number(a));
    d.aktiv = { ids, svar: {}, i: 0, start: Date.now() };
    vis = { slag: "del1", fase: "prov", spor: false };
  } else if (h === "nytt") {
    vis = { slag: "del1", fase: "intro" };
  } else if (vis.fase === "prov") {
    const akt = d.aktiv;
    if (h === "vel") akt.svar[a] = akt.svar[a] === Number(b) ? null : Number(b);
    else if (h === "ga") akt.i = Math.min(Math.max(Number(a), 0), akt.ids.length - 1);
    else if (h === "tid") vis.tid = !vis.tid;
    else if (h === "angre") vis.spor = false;
    else if (h === "lever") {
      const utan = akt.ids.some((id) => akt.svar[id] == null);
      if (utan && a !== "ja") vis.spor = true;
      else {
        const r = del1resultat(bank, akt.ids, akt.svar);
        // A task solved here counts as solved in the trainer too.
        for (const tema of bank.tema)
          for (const q of tema.fusjon.filter((f) => akt.ids.includes(f.id) && !r.feil.includes(f))) {
            framgang.fusjon[q.id] = true;
            const ny = ovingsmerke(tema, q.node, framgang, false);
            if (ny && framgang.node[q.node]?.v !== ny) framgang.node[q.node] = { v: ny, tid: Date.now() };
          }
        d.sett = [...new Set([...d.sett, ...akt.ids])];
        d.sist = { rette: r.rette, total: r.total };
        d.aktiv = null;
        vis = { slag: "del1", fase: "resultat", resultat: r, svar: akt.svar, tal: akt.tal ?? {} };
      }
    }
    if (h !== "lever") vis.spor = false;
  }
  lagre();
  teiknDel1(h === "start" || h === "nytt" || h === "ga" || vis.fase === "resultat");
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
  if (vis.slag === "del1") return del1Klikk(h, a, b);
  if (vis.slag === "node") {
    if (h === "svar") {
      vis.svar[a] = Number(b);
      const q = vis.tema.sett.flatMap((x) => [...x.kontrast.par, ...x.generalisering.oppgaver]).find((x) => x.id === a);
      if (q) vis.forste[a] ??= erRett(q, vis.svar);
      const fus = vis.tema.fusjon.find((f) => f.id === a);
      if (fus && erRett(fus, vis.svar)) {
        framgang.fusjon[a] = true;
        merkOving();
        lagre();
      }
    } else if (h === "kvifor") vis.kvifor[a] = Number(b);
    else if (h === "type") vis.i = finnSteg(vis.steg, a);
    else if (h === "framover") vis.pos[vis.i] = plass() + 1;
    else if (h === "neste") {
      vis.i = Math.min(vis.i + 1, vis.steg.length - 1);
      // Through contrast and generalization: the node is on its way.
      if (vis.steg[vis.i].type === "fusjon" && merkOving(true)) lagre();
    }
    else if (h === "del") {
      vis.del = Number(a);
      vis.fusjonId = null;
    } else if (h === "fusjon") {
      const f = vis.tema.fusjon.find((x) => x.id === a);
      vis.del = f.del;
      vis.fusjonId = a;
    }
    else if (h === "visalt") (vis.visAlt ??= {})[a] = true;
    teiknNode(h === "type" || h === "neste" || h === "framover");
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

// Number answers. In training a form is checked on submit; in a whole Del 1 every keystroke is kept
// and Enter moves on.
app.addEventListener("submit", (e) => {
  const form = e.target.closest("form[data-tal]");
  if (!form || !vis) return;
  e.preventDefault();
  const id = form.dataset.tal;
  if (vis.slag === "del1") return del1Klikk("ga", String(framgang.del1.aktiv.i + 1));
  const q = vis.tema.fusjon.find((f) => f.id === id);
  const verdiar = [...form.querySelectorAll("input")].map((i) => i.value);
  (vis.talverdi ??= {})[id] = verdiar;
  vis.talmelding ??= {};
  vis.talfeil ??= {};
  const r = sjekkTal(q.tal, verdiar);
  delete vis.svar[id];
  vis.talmelding[id] = "";
  if (r.tom) vis.talmelding[id] = q.tal.felt.length > 1 ? "Skriv eit tal i kvart felt." : "Skriv eit tal.";
  else if (r.rett) {
    vis.svar[id] = q.alternativ.findIndex((x) => x.rett);
    framgang.fusjon[id] = true;
    merkOving();
    lagre();
  } else {
    vis.talfeil[id] = (vis.talfeil[id] ?? 0) + 1;
    if (r.alt != null) vis.svar[id] = r.alt;
    else vis.talmelding[id] = "Ikkje rett. Rekn ein gong til.";
  }
  teiknNode();
  if (!r.rett) app.querySelector(`form[data-tal="${CSS.escape(id)}"] input`)?.focus();
});

app.addEventListener("input", (e) => {
  const form = e.target.closest("form[data-tal]");
  if (!form || vis?.slag !== "del1" || vis.fase !== "prov") return;
  const akt = framgang.del1.aktiv;
  const id = form.dataset.tal;
  const q = fusjonFor(id);
  const verdiar = [...form.querySelectorAll("input")].map((i) => i.value);
  (akt.tal ??= {})[id] = verdiar;
  const r = sjekkTal(q.tal, verdiar);
  if (verdiar.every((v) => !v.trim())) delete akt.svar[id];
  else akt.svar[id] = r.rett ? q.alternativ.findIndex((x) => x.rett) : (r.alt ?? -1);
  lagre();
  const nr = app.querySelectorAll(".nr")[akt.i];
  nr?.classList.toggle("svart", akt.svar[id] != null);
});

// Node ids contain a slash ("2P/prosentpoeng") and are URL-encoded: #node/<id>[/type[/aspekt]].
// Other routes: #tema/<id>[/store], #stor/<id>, #del1; anything else is the start page.
function route() {
  const [slag, id, type, aspekt] = location.hash.slice(1).split("/").map((d) => (d ? decodeURIComponent(d) : undefined));
  if (slag === "node" && id) opneNode(id, type, aspekt);
  else if (slag === "stor" && id) opneStor(id);
  else if (slag === "tema" && id) visTema(id, type);
  else if (slag === "del1") opneDel1();
  else visStart();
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
