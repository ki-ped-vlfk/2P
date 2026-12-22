import { createSession, next, answer, result, overlegg, scope, ledige } from "./engine.js";
import { IKON, IKONSTREK } from "./ikon.js";
import { teiknKart } from "./kart.js";
import { lagKode } from "./kode.js";
import { figurSvg } from "./figur.js";
import { nodeFerdig, synleg } from "./trening.js";

const VERSJON = "0.4.0";
const LAGRING = "kartleggar-2P-status";
const UNDERVEGS = "kartleggar-2P-undervegs";
const OVING = "trening-2P-framgang"; // written by the trainer, read-only here (removed by "Slett resultata")
const app = document.getElementById("app");

let bank;
let session = null;
let lagra = { status: {}, svar: [] }; // merged results from all mappings on this device
let nyttResultat = false;
let oving = {}; // node -> { v: "paveg" | "ovd", tid } from the trainer
let medTrening = new Set(); // nodes the trainer has tasks for

// ---------- helpers ----------

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Escape, then turn `code` into <code>. Math stays as $…$ for KaTeX auto-render.
function tekst(s) {
  return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
}

function renderMath(el) {
  window.renderMathInElement?.(el, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$", right: "$", display: false },
    ],
    throwOnError: false,
  });
}

function show(html, focus = true) {
  teiknObs?.disconnect();
  app.innerHTML = html;
  renderMath(app);
  const h = app.querySelector("h1");
  if (h && focus) {
    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }
  window.scrollTo({ top: 0 });
}

const STATUSAR = ["heilt", "ovd", "truleg", "delvis", "ikkje", "ukjend"];
const ETIKETT = { heilt: "Kan", ovd: "Øvd", truleg: "Truleg", delvis: "På veg", ikkje: "Ikkje enno", ukjend: "Ikkje kartlagt" };
// A sign or a shape as well as a colour, so status does not depend on colour vision.
// "Ikkje enno" is a dark open ring: no red and no warning sign on what the pupil has not learnt yet.
const TEIKN = { heilt: "✓", ovd: "✓", truleg: "✓", delvis: "~", ikkje: "", ukjend: "" };
const temaNamn = (id) => bank.tema.find((t) => t.id === id)?.namn ?? id;
// What is shown: the mapping result, lifted by practice done after it. Export uses the mapping only.
const verdiAv = (id) => synleg(lagra.status[id], oving[id]);
const trenLenkje = (id) => `tren.html#node/${encodeURIComponent(id)}`;
// A few emojis at fixed places make the page warmer. They are decoration: hidden from screen readers,
// never in task text and never the only sign of a status. Change or empty them here.
const EMOJI = { ros: "💪", neste: "👉", tid: "⏱", ferdig: "🎉" };
const emo = (k) => (EMOJI[k] ? `<span class="emo" aria-hidden="true">${EMOJI[k]}</span>` : "");
const prikk = (v) => `<span class="prikk p-${v}" aria-hidden="true">${TEIKN[v]}</span>`;

// A session-like object over the merged results, so engine summaries work on it.
function samla() {
  const s = createSession(bank, bank.tema.map((t) => t.id));
  s.status = lagra.status;
  s.svar = lagra.svar;
  return s;
}

// ---------- map (home) ----------

// Below this width the map is drawn tall, in two columns.
const SMALT = 640;

function klyngjer() {
  return bank.kartgrupper.flatMap((g, gi) => g.klyngjer.map((k) => ({ ...k, gruppe: g, gi: (gi % 4) + 1 })));
}

function teljing(nodar) {
  const t = Object.fromEntries(STATUSAR.map((k) => [k, 0]));
  for (const n of nodar) t[verdiAv(n)]++;
  return t;
}

function nodeKnapp(id, stopp = []) {
  const v = verdiAv(id);
  const her = stopp.includes(id) ? " start-her" : "";
  return `<button class="node n-${v}${her}" data-node="${esc(id)}">${prikk(v)}<span>${esc(bank.nodar[id].namn)}</span><span class="sr">, ${ETIKETT[v]}</span></button>`;
}

// The next steps: where the mapping stopped, minus what has been practised since.
// Those the trainer has tasks for come first, so the next step is something to do.
function stoppunkt() {
  const stopp = result(samla())
    .stopp.map((x) => x.node)
    .filter((n) => !["ovd", "heilt"].includes(verdiAv(n)));
  return [...stopp.filter((n) => medTrening.has(n)), ...stopp.filter((n) => !medTrening.has(n))].slice(0, 3);
}

// ---------- portions ----------
// The mapping is taken one topic at a time. A topic can be continued later: what was tested is kept.

const kartlagt = (t) => t.nodar.some((n) => lagra.status[n]);

// Tested results for the topics' own nodes that still stand. A node practised after its test is asked
// again. Prerequisites from outside the topic are left out: a miss on a shared prerequisite in one
// portion must not close the next topic before its first, easy question.
function kjend(temaIds) {
  const eigne = new Set(bank.tema.filter((t) => temaIds.includes(t.id)).flatMap((t) => t.nodar));
  return Object.fromEntries(Object.entries(lagra.status).filter(([n, st]) => eigne.has(n) && st.kjelde === "testa" && verdiAv(n) === st.verdi));
}

// Questions left to ask in a topic, given what is known.
function att(temaId) {
  return ledige(createSession(bank, [temaId], { kjend: kjend([temaId]) }), temaId);
}

// The next portion: the first topic not started, else the first with something left to ask.
function nestePorsjon() {
  const ustarta = bank.tema.find((t) => !kartlagt(t));
  if (ustarta) return { tema: ustarta, vidare: false };
  const meir = bank.tema.find((t) => att(t.id) > 0);
  return meir ? { tema: meir, vidare: true } : null;
}

// id: a topic, or "alle" for every topic with a pause between them. nytt: start the topic over.
function startKartlegging(id, nytt = false) {
  const ids = id === "alle" ? bank.tema.map((t) => t.id) : [id];
  session = createSession(bank, ids, nytt ? {} : { kjend: kjend(ids) });
  sporsmalSkjerm();
}

function route() {
  if (session) return;
  const id = decodeURIComponent(location.hash.slice(1));
  // #kartlegg/<tema>: the trainer's link straight into a portion.
  const direkte = id.startsWith("kartlegg/") ? bank.tema.find((t) => t.id === id.slice(9)) : null;
  if (direkte) {
    history.replaceState(null, "", location.pathname + location.search);
    startKartlegging(direkte.id, att(direkte.id) === 0);
  } else if (klyngjer().some((k) => k.id === id)) klyngeSkjerm(id);
  else oversikt();
}

// The legend. "Øvd" and "Truleg" are only explained when the pupil has any.
function forklaring() {
  const kjende = new Set([...Object.keys(lagra.status), ...Object.keys(oving)].map(verdiAv));
  const vis = STATUSAR.filter((k) => (k !== "ovd" && k !== "truleg") || kjende.has(k));
  return `<ul class="forklaring">${vis.map((k) => `<li>${prikk(k)}${ETIKETT[k]}</li>`).join("")}</ul>`;
}

// Top of the home page when there are results: what the pupil has first, then one next step.
function resultatTopp(stopp) {
  const kjende = [...new Set([...Object.keys(lagra.status), ...Object.keys(oving)])].filter((n) => bank.nodar[n]);
  const kan = kjende.filter((n) => ["heilt", "ovd"].includes(verdiAv(n)));
  const paVeg = kjende.filter((n) => verdiAv(n) === "delvis");
  const vist = kan.length ? kan.slice(0, 4) : paVeg.slice(0, 2);
  const fleireKan = kan.length - (kan.length ? vist.length : 0);
  const fleireVeg = paVeg.length - (kan.length ? 0 : vist.length);
  const merke = (t) => `<span class="talmerke">${t}</span>`;
  const ros = nyttResultat ? `Bra jobba ${emo("ros")} ` : "";
  const medDeg = vist.length
    ? `<section class="med-deg"><h2>${ros}Dette har du med deg</h2>
        <div class="nodar">${vist.map((n) => nodeKnapp(n)).join("")}${fleireKan > 0 ? merke(`+ ${fleireKan} til`) : ""}${fleireVeg > 0 ? merke(`${kan.length ? "" : "+ "}${fleireVeg} på veg`) : ""}</div></section>`
    : nyttResultat && stopp.length
      ? `<section class="med-deg"><h2>Bra jobba ${emo("ros")} No veit me kvar du startar</h2></section>`
      : "";
  if (!stopp.length) return medDeg + (nyttResultat ? `<section class="med-deg"><h2>${vist.length ? "" : "Bra jobba. "}Du stoppa ikkje nokon stad ${emo("ferdig")}</h2></section>` : "");
  const [neste, ...andre] = stopp;
  const handling = medTrening.has(neste)
    ? `<a class="knapp primar" href="${trenLenkje(neste)}">Øv no</a>`
    : `<button class="primar" data-node="${esc(neste)}">Sjå korleis</button>`;
  return `${medDeg}
    <section class="neste-steg"><div><p class="neste-merke">${emo("neste")} Neste steg${medTrening.has(neste) ? " · ca. 5 min" : ""}</p><h2>${esc(bank.nodar[neste].namn)}</h2></div>${handling}</section>
    ${andre.length ? `<details class="fleire"><summary>Fleire forslag</summary><div class="nodar">${andre.map((n) => nodeKnapp(n, stopp)).join("")}</div></details>` : ""}`;
}

function oversikt() {
  const stopp = stoppunkt();
  const harResultat = Object.keys(lagra.status).length > 0;
  const tema = klyngjer().map((k) => {
    const t = teljing(k.nodar);
    const harStatus = t.ukjend < k.nodar.length;
    return {
      id: k.id,
      namn: k.namn,
      g: k.gi,
      etikett: `${k.namn}, ${k.nodar.length} ting${harStatus ? `, ${t.heilt} kan du` : ""}`,
      nodar: k.nodar.map((n) => ({ namn: bank.nodar[n].namn, status: verdiAv(n), her: stopp.includes(n) })),
    };
  });
  const grupper = bank.kartgrupper.map((g, gi) => ({ g: (gi % 4) + 1, namn: g.namn }));
  const kartSvg = (smal) => teiknKart({ tema, grupper, ikon: IKONSTREK, smal, namn: bank.kart.kode });

  const startHer = resultatTopp(stopp);

  show(
    `<h1 class="sr">Matematikk 2P</h1>
    ${startHer}
    ${harResultat ? "" : porsjonsval(false)}
    <div class="tankekart">${kartSvg(app.clientWidth < SMALT)}</div>
    ${harResultat ? porsjonsval(true, stopp.length > 0) : ""}
    <div class="fot">
      ${forklaring()}
      ${
        harResultat
          ? `<div class="fot-knappar"><button class="sekundar liten" id="del">Del med lærar</button>
             <button class="sekundar liten" id="slett">Slett resultata</button></div>`
          : ""
      }
    </div>
    <dialog id="detalj"></dialog>`,
    nyttResultat,
  );
  nyttResultat = false;
  bind();
  // Redraw when the width crosses between the wide and the tall layout.
  const flate = app.querySelector(".tankekart");
  let smal = app.clientWidth < SMALT;
  teiknObs = new ResizeObserver(() => {
    if (!flate.isConnected) return teiknObs?.disconnect();
    const no = app.clientWidth < SMALT;
    if (no !== smal) flate.innerHTML = kartSvg((smal = no));
  });
  teiknObs.observe(app);
}

// The main action on the home page: one topic, about five minutes.
// Secondary when the page already shows a next step to practise, so there is one main button.
function porsjonsval(harResultat, harNeste = false) {
  const p = nestePorsjon();
  const tal = bank.tema.filter(kartlagt).length;
  const verb = !harResultat ? "Start" : p?.vidare ? "Kartlegg vidare" : "Kartlegg neste";
  return `<div class="porsjon">
    ${p ? `<button class="${harNeste ? "sekundar" : "primar"}" data-kartlegg="${esc(p.tema.id)}">${emo("tid")} ${verb}: ${esc(p.tema.namn)}</button>` : ""}
    <p class="meta">${harResultat ? `${tal} av ${bank.tema.length} tema kartlagde. ` : ""}${p ? "Ca. 5 min. Ikkje ei prøve, og ingen ser svara dine." : ""}</p>
    ${p ? `<button class="lenkje" data-kartlegg="alle">Alle tema etter kvarandre</button>` : ""}
  </div>`;
}

function klyngeSkjerm(id) {
  const k = klyngjer().find((x) => x.id === id);
  const stopp = stoppunkt();
  const t = teljing(k.nodar);
  const harStatus = t.ukjend < k.nodar.length;
  show(`
    <a class="tilbake" href="#">← Heile kartet</a>
    <div class="klynge-topp g-${k.gi}">
      <span class="ikon">${IKON[k.id] ?? ""}</span>
      <div class="klynge-tittel"><h1>${esc(k.namn)}</h1>
      <span class="gruppemerke">${esc(k.gruppe.namn)}</span>${harStatus && t.heilt ? `<span class="meta">${t.heilt} av ${k.nodar.length} kan du</span>` : ""}</div>
      ${
        k.kartlegg
          ? !harStatus
            ? `<button class="primar" data-kartlegg="${esc(k.id)}">${emo("tid")} Kartlegg · 5 min</button>`
            : att(k.id) > 0
              ? `<button class="sekundar" data-kartlegg="${esc(k.id)}">Kartlegg vidare</button>`
              : `<button class="sekundar" data-kartlegg="${esc(k.id)}" data-nytt>Kartlegg på nytt</button>`
          : `<span class="meta">Kartlegging kjem</span>`
      }
    </div>
    <ul class="kvister g-${k.gi}">${k.nodar.map((n) => `<li>${nodeKnapp(n, stopp)}</li>`).join("")}</ul>
    ${forklaring()}
    <dialog id="detalj"></dialog>`);
  bind();
}

function bind() {
  app.querySelectorAll("[data-node]").forEach((b) => (b.onclick = () => visNode(b.dataset.node)));
  app.querySelectorAll("[data-kartlegg]").forEach((b) => {
    b.onclick = () => startKartlegging(b.dataset.kartlegg, "nytt" in b.dataset);
  });
  document.getElementById("del")?.addEventListener("click", delDialog);
  document.getElementById("slett")?.addEventListener("click", slettDialog);
}

// Watches the home map's width; disconnected whenever another view is shown.
let teiknObs = null;

// ---------- dialogs ----------

function opne(html) {
  const d = document.getElementById("detalj");
  d.innerHTML = html;
  renderMath(d);
  d.querySelector(".lukk").onclick = () => d.close();
  d.onclick = (e) => {
    if (e.target === d) d.close();
  };
  if (!d.open) d.showModal();
  return d;
}

function visNode(id) {
  const n = bank.nodar[id];
  const st = lagra.status[id];
  const v = verdiAv(id);
  const svar = lagra.svar.filter((x) => x.node === id);
  const pre = n.pre.filter((p) => bank.nodar[p]);
  opne(`
    <div class="dialog-topp">
      <h2>${esc(n.namn)}</h2>
      <button class="lukk" aria-label="Lukk">×</button>
    </div>
    <p class="status-merke">${prikk(v)}${ETIKETT[v]}${v === "truleg" ? ": ut frå andre svar, ikkje spurt om" : v === "ovd" ? ": i trenaren" : ""}</p>
    <p>${tekst(n.tekst_elev)}</p>
    ${st?.misoppfatning && v !== "ovd" ? `<div class="merknad"><strong>Vanleg felle:</strong> ${tekst(st.misoppfatning)}</div>` : ""}
    ${medTrening.has(id) ? `<p><a class="knapp primar" href="${trenLenkje(id)}">Øv på dette</a></p>` : ""}
    ${pre.length ? `<p class="meta byggjer">Byggjer på: ${pre.map((p) => esc(bank.nodar[p].namn)).join(", ")}</p>` : ""}
    <p class="meta"><a href="omgrepskart.html#${encodeURIComponent(id.split("/").pop())}">Sjå i omgrepskartet</a></p>
    ${n.doeme ? `<details><summary>Døme</summary><p>${tekst(n.doeme)}</p></details>` : ""}
    ${
      svar.length
        ? `<details><summary>Svara dine (${svar.length})</summary>${svar
            .map((x) => {
              const q = bank.sporsmal.find((s) => s.id === x.id);
              if (!q) return "";
              return `<div class="svar"><p>${tekst(q.stamme)}</p>
                <p><strong>${x.rett ? "✓ Rett" : "Rett svar"}:</strong> ${tekst(q.alternativ.find((a) => a.rett).tekst)}</p>
                <p class="forklaring-tekst">${tekst(q.forklaring)}</p></div>`;
            })
            .join("")}</details>`
        : ""
    }`);
}

function eksportDialog() {
  const data = JSON.stringify(overlegg(samla(), new Date(), VERSJON), null, 2);
  const d = opne(`
    <div class="dialog-topp"><h2>Til fagkartet</h2><button class="lukk" aria-label="Lukk">×</button></div>
    <p>Opne fila i fagkartet for 2P under «Eigenvurdering». Namnet ditt er ikkje med, og «truleg» blir ikkje teke med.</p>
    <div class="knapperad">
      <button class="primar" id="last-ned">Last ned fil</button>
      <button class="sekundar" id="kopier">Kopier</button>
    </div>`);
  d.querySelector("#last-ned").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    a.download = `2P-eigenvurdering-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  d.querySelector("#kopier").onclick = async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(data);
      b.textContent = "Kopiert";
    } catch {
      b.textContent = "Kunne ikkje kopiere";
    }
  };
}

// Nodes the pupil has finished in the trainer (read-only here; the trainer owns the data).
async function trenaFerdig() {
  try {
    const framgang = JSON.parse(localStorage.getItem(OVING) ?? "null");
    if (!framgang?.fusjon || !Object.keys(framgang.fusjon).length) return [];
    const trening = await (await fetch("data/trening.json")).json();
    return trening.tema.flatMap((t) => t.nodar.filter((n) => nodeFerdig(t, n, framgang)));
  } catch {
    return [];
  }
}

// A code with status per node and nothing else. The pupil hands it to the teacher.
async function delDialog() {
  const trena = await trenaFerdig();
  const kode = lagKode(lagra.status, trena);
  // Counted from the mapping itself, which is what the code holds.
  const t = {};
  for (const st of Object.values(lagra.status)) t[st.verdi] = (t[st.verdi] ?? 0) + 1;
  const linje = (v) => (t[v] ? `<li>${prikk(v)}${ETIKETT[v]}: ${t[v]}</li>` : "");
  const d = opne(`
    <div class="dialog-topp"><h2>Del med lærar</h2><button class="lukk" aria-label="Lukk">×</button></div>
    <p>Lim koden inn der læraren ber om det. Namnet ditt er ikkje med.</p>
    <output class="delkode">${esc(kode)}</output>
    <div class="knapperad"><button class="primar" id="kopier">Kopier koden</button></div>
    <details><summary>Sjå kva som blir delt</summary>
      <ul class="forklaring">${["heilt", "truleg", "delvis", "ikkje"].map(linje).join("")}</ul>
      <p>Koden seier kva status kvar ting i kartet har${trena.length ? `, og at du er ferdig med ${trena.length} i trenaren` : ""}. Svara dine og tida du brukte er ikkje med.</p>
    </details>
    <p class="meta"><button class="lenkje" id="tilfagkart">Last ned som fil til fagkartet</button></p>`);
  d.querySelector("#tilfagkart").onclick = eksportDialog;
  d.querySelector("#kopier").onclick = async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(kode);
      b.textContent = "Kopiert";
    } catch {
      b.textContent = "Merk koden og kopier";
    }
  };
}

function slettDialog() {
  const d = opne(`
    <div class="dialog-topp"><h2>Slett resultata?</h2><button class="lukk" aria-label="Lukk">×</button></div>
    <p>Alt du har svart og øvd på denne eininga blir borte. Gjer dette på ei delt maskin før du går.</p>
    <div class="knapperad">
      <button class="fare" id="ja-slett">Slett</button>
      <button class="sekundar" id="nei">Avbryt</button>
    </div>`);
  d.querySelector("#nei").onclick = () => d.close();
  d.querySelector("#ja-slett").onclick = () => {
    lagra = { status: {}, svar: [] };
    oving = {};
    try {
      localStorage.removeItem(LAGRING);
      localStorage.removeItem(UNDERVEGS);
      localStorage.removeItem(OVING);
    } catch {
      /* ignore */
    }
    d.close();
    oversikt();
  };
}

// ---------- question ----------

// Between topics in "Alle tema etter kvarandre": a breather, and a way out with the results kept.
function pauseSkjerm(cur) {
  show(`
    <section class="sporsmal pause">
      <h1>Bra jobba ${emo("ros")}</h1>
      <p>${esc(temaNamn(session.vistTema))} er kartlagt.</p>
      <div class="knapperad">
        <button class="primar" id="vidare">Neste: ${esc(temaNamn(cur.tema))}</button>
        <button class="sekundar" id="stopp">Ferdig for no</button>
      </div>
    </section>`);
  document.getElementById("vidare").onclick = () => {
    session.vistTema = cur.tema;
    sporsmalSkjerm(cur);
  };
  document.getElementById("stopp").onclick = () => ferdig(true);
}

function sporsmalSkjerm(cur = next(session)) {
  if (!cur) {
    ferdig(true);
    return;
  }
  if (session.vistTema && session.vistTema !== cur.tema) return pauseSkjerm(cur);
  session.vistTema = cur.tema;
  const { q, order } = cur;
  // Dots for the portion: the pupil sees that it is short and where they are.
  const nr = (session.perTema[cur.tema] ?? 0) + 1;
  const prikkar = Array.from({ length: session.maxPerTema }, (_, i) => `<i class="${i + 1 < nr ? "gjort" : i + 1 === nr ? "no" : ""}"></i>`).join("");
  const bokstav = "ABCDE";
  const tabell = q.tabell
    ? `<div class="tabellramme"><table><thead><tr>${q.tabell.hovud.map((c) => `<th>${tekst(c)}</th>`).join("")}</tr></thead>
       <tbody>${q.tabell.rader.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${tekst(c)}</th>` : `<td>${tekst(c)}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`
    : "";
  const kode = q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : "";
  show(`
    <section class="sporsmal">
      <div class="status">
        <span class="framdrift-rad"><span class="meta">${esc(temaNamn(cur.tema))}</span>
          <span class="porsjonsprikkar" role="img" aria-label="Spørsmål ${nr} av maks ${session.maxPerTema}">${prikkar}</span></span>
        <button class="sekundar liten" id="avbryt">Avbryt</button>
      </div>
      <h1 class="sr">Kartlegging</h1>
      <h2 class="stamme">${tekst(q.stamme)}</h2>
      ${tabell}${figurSvg(q.figur)}${kode}
      <div class="alternativ">
        ${order
          .map(
            (i, k) => `<button class="alt" aria-pressed="false" data-i="${i}">
              <span class="bokstav" aria-hidden="true">${bokstav[k]}</span><span>${tekst(q.alternativ[i].tekst)}</span></button>`,
          )
          .join("")}
      </div>
      <div class="sikkerheit" hidden>
        <p id="sikker-tittel" class="sr">Kor sikker er du?</p>
        <button class="primar" data-sikker="1" aria-describedby="sikker-tittel">Sikker</button>
        <button class="sekundar" data-sikker="0" aria-describedby="sikker-tittel">Usikker</button>
      </div>
      <button class="sekundar veit-ikkje" id="veit-ikkje">Har ikkje lært dette enno</button>
    </section>`);

  let valt = null;
  const sikkerheit = app.querySelector(".sikkerheit");
  app.querySelectorAll(".alt").forEach((b) => {
    b.onclick = () => {
      app.querySelectorAll(".alt").forEach((x) => x.setAttribute("aria-pressed", "false"));
      b.setAttribute("aria-pressed", "true");
      valt = Number(b.dataset.i);
      sikkerheit.hidden = false;
      sikkerheit.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
  });
  app.querySelectorAll("[data-sikker]").forEach((b) => (b.onclick = () => svar(valt, b.dataset.sikker === "1")));
  document.getElementById("veit-ikkje").onclick = () => svar(null, false);
  // Leaving keeps what was answered.
  document.getElementById("avbryt").onclick = () => ferdig(false);
}

function svar(altIndex, sikker) {
  answer(session, altIndex, sikker);
  lagreUndervegs();
  sporsmalSkjerm();
}

// Merge a mapping into the saved results. A tested status always wins over an inferred one,
// and answers are only replaced for nodes this mapping tested again.
function flett(s) {
  const testaNo = new Set(s.svar.map((x) => x.node));
  const tid = Date.now();
  for (const [n, ny] of Object.entries(s.status)) {
    const gammal = lagra.status[n];
    // The time lets practice done after the mapping lift what the map shows.
    if (ny.kjelde === "testa" || gammal?.kjelde !== "testa") lagra.status[n] = ny.tid ? ny : { ...ny, tid };
  }
  // Inferred results from an earlier mapping of the same topics give way to the new one.
  const dekte = new Set(s.temaQueue.flatMap((t) => [...scope(s, t), ...bank.tema.find((x) => x.id === t).nodar]));
  for (const n of dekte) if (!s.status[n] && lagra.status[n]?.kjelde === "utleidd") delete lagra.status[n];
  lagra.svar = [...lagra.svar.filter((x) => !testaNo.has(x.node)), ...s.svar];
}

function ferdig(heilt) {
  if (session.svar.length) flett(session);
  lagre();
  try {
    localStorage.removeItem(UNDERVEGS);
  } catch {
    /* ignore */
  }
  nyttResultat = heilt;
  session = null;
  if (heilt && location.hash) history.replaceState(null, "", location.pathname + location.search);
  route();
}

// ---------- storage (this device only) ----------

function lagre() {
  try {
    localStorage.setItem(LAGRING, JSON.stringify({ ...lagra, tid: Date.now() }));
  } catch {
    /* private mode or full storage: results still show this visit */
  }
}

// After each answer, so a reload or a closed tab keeps what was answered.
function lagreUndervegs() {
  try {
    localStorage.setItem(UNDERVEGS, JSON.stringify({ tema: session.temaQueue, status: session.status, svar: session.svar }));
  } catch {
    /* ignore */
  }
}

function les() {
  let ut = { status: {}, svar: [] };
  try {
    const d = JSON.parse(localStorage.getItem(LAGRING) ?? "null");
    if (d && d.status && typeof d.status === "object" && Array.isArray(d.svar)) ut = { status: d.status, svar: d.svar };
    // Older versions stored inferred nodes as "heilt".
    for (const st of Object.values(ut.status)) if (st.kjelde === "utleidd") st.verdi = "truleg";
  } catch {
    /* ignore */
  }
  return ut;
}

// Practice marks from the trainer.
function lesOving() {
  try {
    const d = JSON.parse(localStorage.getItem(OVING) ?? "null");
    return d && d.node && typeof d.node === "object" ? d.node : {};
  } catch {
    return {};
  }
}

function hentUndervegs() {
  try {
    const u = JSON.parse(localStorage.getItem(UNDERVEGS) ?? "null");
    localStorage.removeItem(UNDERVEGS);
    if (u && Array.isArray(u.tema) && u.status && Array.isArray(u.svar) && u.svar.length) {
      const s = createSession(bank, u.tema);
      s.status = u.status;
      s.svar = u.svar;
      flett(s);
      lagre();
    }
  } catch {
    /* ignore */
  }
}

// ---------- boot ----------

// The list of nodes with training is optional: without it the map only lacks the links to the trainer.
const treningsnodar = fetch("data/trening-nodar.json")
  .then((r) => (r.ok ? r.json() : []))
  .catch(() => []);

Promise.all([fetch("data/kartleggar.json").then((r) => r.json()), treningsnodar])
  .then(([b, tn]) => {
    bank = b;
    medTrening = new Set(Array.isArray(tn) ? tn : []);
    lagra = les();
    oving = lesOving();
    hentUndervegs();
    window.addEventListener("hashchange", route);
    route();
  })
  .catch(() => {
    app.innerHTML = `<section class="sporsmal"><h1>Noko gjekk gale</h1><p>Fann ikkje innhaldet. Last sida på nytt.</p></section>`;
  });
