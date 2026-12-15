import { createSession, next, answer, result, overlegg, currentTema, scope } from "./engine.js";
import { IKON, IKONSTREK } from "./ikon.js";
import { teiknKart } from "./kart.js";
import { lagKode } from "./kode.js";
import { nodeFerdig } from "./trening.js";

const VERSJON = "0.4.0";
const LAGRING = "kartleggar-2P-status";
const UNDERVEGS = "kartleggar-2P-undervegs";
const app = document.getElementById("app");

let bank;
let session = null;
let lagra = { status: {}, svar: [] }; // merged results from all mappings on this device
let nyttResultat = false;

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

const STATUSAR = ["heilt", "truleg", "delvis", "ikkje", "ukjend"];
const ETIKETT = { heilt: "Kan", truleg: "Truleg", delvis: "Delvis", ikkje: "Øv på", ukjend: "Ikkje kartlagt" };
// A sign as well as a colour, so status does not depend on colour vision.
const TEIKN = { heilt: "✓", truleg: "✓", delvis: "~", ikkje: "!", ukjend: "" };
const temaNamn = (id) => bank.tema.find((t) => t.id === id)?.namn ?? id;
const verdiAv = (id) => lagra.status[id]?.verdi ?? "ukjend";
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

function stoppunkt() {
  return result(samla()).stopp.slice(0, 3).map((x) => x.node);
}

function route() {
  if (session) return;
  const id = decodeURIComponent(location.hash.slice(1));
  if (klyngjer().some((k) => k.id === id)) klyngeSkjerm(id);
  else oversikt();
}

function forklaring() {
  return `<ul class="forklaring">${STATUSAR.map((k) => `<li>${prikk(k)}${ETIKETT[k]}</li>`).join("")}</ul>`;
}

function oversikt() {
  const stopp = stoppunkt();
  const harResultat = Object.keys(lagra.status).length > 0;
  const tema = klyngjer().map((k) => {
    const t = teljing(k.nodar);
    const kartlagt = t.ukjend < k.nodar.length;
    return {
      id: k.id,
      namn: k.namn,
      g: k.gi,
      etikett: `${k.namn}, ${k.nodar.length} ting${kartlagt ? `, ${t.heilt} kan du` : ""}`,
      nodar: k.nodar.map((n) => ({ namn: bank.nodar[n].namn, status: verdiAv(n), her: stopp.includes(n) })),
    };
  });
  const grupper = bank.kartgrupper.map((g, gi) => ({ g: (gi % 4) + 1, namn: g.namn }));
  const kartSvg = (smal) => teiknKart({ tema, grupper, ikon: IKONSTREK, smal, namn: bank.kart.kode });

  const startHer = stopp.length
    ? `<section class="start-her-band"><h2>${nyttResultat ? "Ferdig. Start her" : "Start her"}</h2>
        <div class="nodar">${stopp.map((n) => nodeKnapp(n, stopp)).join("")}</div></section>`
    : nyttResultat
      ? `<section class="start-her-band ok"><h2>Ferdig. Du stoppa ikkje nokon stad</h2></section>`
      : "";

  show(
    `<h1 class="sr">Matematikk 2P</h1>
    ${startHer}
    <div class="tankekart">${kartSvg(app.clientWidth < SMALT)}</div>
    <div class="knapperad midt"><button class="primar" data-kartlegg="alle">Kartlegg meg</button></div>
    <div class="fot">
      ${forklaring()}
      ${
        harResultat
          ? `<div class="fot-knappar"><button class="sekundar liten" id="del">Del med lærar</button>
             <button class="sekundar liten" id="eksport">Til fagkartet</button>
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

function klyngeSkjerm(id) {
  const k = klyngjer().find((x) => x.id === id);
  const stopp = stoppunkt();
  const t = teljing(k.nodar);
  const kartlagt = t.ukjend < k.nodar.length;
  show(`
    <a class="tilbake" href="#">← Heile kartet</a>
    <div class="klynge-topp g-${k.gi}">
      <span class="ikon">${IKON[k.id] ?? ""}</span>
      <div class="klynge-tittel"><h1>${esc(k.namn)}</h1>
      <span class="gruppemerke">${esc(k.gruppe.namn)}</span>${kartlagt ? `<span class="meta">${t.heilt} av ${k.nodar.length} kan du</span>` : ""}</div>
      ${
        k.kartlegg
          ? `<button class="${kartlagt ? "sekundar" : "primar"}" data-kartlegg="${esc(k.id)}">${kartlagt ? "Kartlegg på nytt" : "Kartlegg"}</button>`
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
    b.onclick = () => {
      const id = b.dataset.kartlegg;
      session = createSession(bank, id === "alle" ? bank.tema.map((t) => t.id) : [id]);
      sporsmalSkjerm();
    };
  });
  document.getElementById("del")?.addEventListener("click", delDialog);
  document.getElementById("eksport")?.addEventListener("click", eksportDialog);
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
  d.showModal();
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
    <p class="status-merke">${prikk(v)}${ETIKETT[v]}${v === "truleg" ? ": ut frå andre svar, ikkje spurt om" : ""}</p>
    <p>${tekst(n.tekst_elev)}</p>
    ${st?.misoppfatning ? `<div class="merknad"><strong>Svaret ditt tyda på:</strong> ${tekst(st.misoppfatning)}</div>` : ""}
    ${pre.length ? `<p class="meta byggjer">Byggjer på: ${pre.map((p) => esc(bank.nodar[p].namn)).join(", ")}</p>` : ""}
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
    const framgang = JSON.parse(localStorage.getItem("trening-2P-framgang") ?? "null");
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
  const t = teljing(Object.keys(lagra.status));
  const linje = (v) => (t[v] ? `<li>${prikk(v)}${ETIKETT[v]}: ${t[v]}</li>` : "");
  const d = opne(`
    <div class="dialog-topp"><h2>Del med lærar</h2><button class="lukk" aria-label="Lukk">×</button></div>
    <p>Lim koden inn der læraren ber om det. Namnet ditt er ikkje med.</p>
    <output class="delkode">${esc(kode)}</output>
    <div class="knapperad"><button class="primar" id="kopier">Kopier koden</button></div>
    <details><summary>Sjå kva som blir delt</summary>
      <ul class="forklaring">${["heilt", "truleg", "delvis", "ikkje"].map(linje).join("")}</ul>
      <p>Koden seier kva status kvar ting i kartet har${trena.length ? `, og at du er ferdig med ${trena.length} i trenaren` : ""}. Svara dine og tida du brukte er ikkje med.</p>
    </details>`);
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
    <p>Alt du har svart på denne eininga blir borte. Gjer dette på ei delt maskin før du går.</p>
    <div class="knapperad">
      <button class="fare" id="ja-slett">Slett</button>
      <button class="sekundar" id="nei">Avbryt</button>
    </div>`);
  d.querySelector("#nei").onclick = () => d.close();
  d.querySelector("#ja-slett").onclick = () => {
    lagra = { status: {}, svar: [] };
    try {
      localStorage.removeItem(LAGRING);
      localStorage.removeItem(UNDERVEGS);
    } catch {
      /* ignore */
    }
    d.close();
    oversikt();
  };
}

// ---------- question ----------

function sporsmalSkjerm() {
  const cur = next(session);
  if (!cur) {
    ferdig(true);
    return;
  }
  const { q, order } = cur;
  const bokstav = "ABCDE";
  const tabell = q.tabell
    ? `<div class="tabellramme"><table><thead><tr>${q.tabell.hovud.map((c) => `<th>${tekst(c)}</th>`).join("")}</tr></thead>
       <tbody>${q.tabell.rader.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${tekst(c)}</th>` : `<td>${tekst(c)}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`
    : "";
  const kode = q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : "";
  show(`
    <section class="sporsmal">
      <div class="status">
        <span class="meta">${esc(temaNamn(currentTema(session)))}, spørsmål ${session.svar.length + 1}</span>
        <button class="sekundar liten" id="avbryt">Avbryt</button>
      </div>
      <h1 class="sr">Kartlegging</h1>
      <h2 class="stamme">${tekst(q.stamme)}</h2>
      ${tabell}${kode}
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
        <button class="sekundar" data-sikker="0" aria-describedby="sikker-tittel">Gjetta</button>
      </div>
      <button class="lenkje veit-ikkje" id="veit-ikkje">Veit ikkje</button>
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
  for (const [n, ny] of Object.entries(s.status)) {
    const gammal = lagra.status[n];
    if (ny.kjelde === "testa" || gammal?.kjelde !== "testa") lagra.status[n] = ny;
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

fetch("data/kartleggar.json")
  .then((r) => r.json())
  .then((b) => {
    bank = b;
    lagra = les();
    hentUndervegs();
    window.addEventListener("hashchange", route);
    route();
  })
  .catch(() => {
    app.innerHTML = `<section class="sporsmal"><h1>Noko gjekk gale</h1><p>Fann ikkje innhaldet. Last sida på nytt.</p></section>`;
  });
