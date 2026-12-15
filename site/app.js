import { createSession, next, answer, result, overlegg, currentTema, scope } from "./engine.js";
import { IKON } from "./ikon.js";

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

// Clockwise slots around the centre of a 3×3 grid, so each topic group sits together.
const RING = ["1/1", "1/2", "1/3", "2/3", "3/3", "3/2", "3/1", "2/1"];

function klyngjer() {
  return bank.kartgrupper.flatMap((g, gi) => g.klyngjer.map((k) => ({ ...k, gruppe: g, gi: (gi % 4) + 1 })));
}

function teljing(nodar) {
  const t = Object.fromEntries(STATUSAR.map((k) => [k, 0]));
  for (const n of nodar) t[verdiAv(n)]++;
  return t;
}

function bar(t) {
  const sum = Object.values(t).reduce((a, b) => a + b, 0) || 1;
  return `<span class="minibar" aria-hidden="true">${STATUSAR.filter((k) => t[k])
    .map((k) => `<span class="s-${k}" style="flex:${t[k] / sum}"></span>`)
    .join("")}</span>`;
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
  const boblar = klyngjer()
    .map((k, i) => {
      const t = teljing(k.nodar);
      const kartlagt = t.ukjend < k.nodar.length;
      return `<a class="boble g-${k.gi}" href="#${esc(k.id)}" style="grid-area:${RING[i]}" data-boble>
        <span class="ikon">${IKON[k.id] ?? ""}</span>
        <span class="boble-namn">${esc(k.namn)}</span>
        ${kartlagt ? `${bar(t)}<span class="sr">${t.heilt} av ${k.nodar.length} kan du</span>` : `<span class="meta">${k.nodar.length} ting</span>`}
      </a>`;
    })
    .join("");

  const startHer = stopp.length
    ? `<section class="start-her-band"><h2>${nyttResultat ? "Ferdig. Start her" : "Start her"}</h2>
        <div class="nodar">${stopp.map((n) => nodeKnapp(n, stopp)).join("")}</div></section>`
    : nyttResultat
      ? `<section class="start-her-band ok"><h2>Ferdig. Du stoppa ikkje nokon stad</h2></section>`
      : "";

  show(
    `<h1 class="sr">Matematikk 2P</h1>
    ${startHer}
    <div class="tankekart">
      <svg class="liner" aria-hidden="true"></svg>
      <div class="hub" data-hub><span>2P</span></div>
      ${boblar}
    </div>
    <div class="knapperad midt"><button class="primar" data-kartlegg="alle">Kartlegg meg</button></div>
    <div class="fot">
      ${forklaring()}
      ${
        harResultat
          ? `<div class="fot-knappar"><button class="sekundar liten" id="eksport">Til fagkartet</button>
             <button class="sekundar liten" id="slett">Slett resultata</button></div>`
          : ""
      }
    </div>
    <dialog id="detalj"></dialog>`,
    nyttResultat,
  );
  nyttResultat = false;
  bind();
  teikn(() => {
    const kart = app.querySelector(".tankekart");
    const hub = kart.querySelector("[data-hub]");
    return [...kart.querySelectorAll("[data-boble]")].map((b) => ({ fra: hub, til: b, gi: b.className.match(/g-(\d)/)[1] }));
  }, "rett");
}

// Layers by prerequisites inside the cluster: a node sits one layer below its deepest prerequisite.
function lag(k) {
  const inne = new Set(k.nodar);
  const djupn = {};
  const d = (n) => (djupn[n] ??= Math.max(0, ...bank.nodar[n].pre.filter((p) => inne.has(p)).map((p) => d(p) + 1)));
  k.nodar.forEach(d);
  const rader = [];
  for (const n of k.nodar) (rader[djupn[n]] ??= []).push(n);
  return rader;
}

// Prerequisite edges inside the cluster, without those implied by a longer chain.
function reduserte(nodar) {
  const inne = new Set(nodar);
  const pre = (n) => bank.nodar[n].pre.filter((p) => inne.has(p));
  const naar = (fra, mal, seen = new Set()) => pre(fra).some((p) => p === mal || (!seen.has(p) && (seen.add(p), naar(p, mal, seen))));
  return nodar.flatMap((n) => pre(n).filter((p) => !pre(n).some((q) => q !== p && naar(q, p))).map((p) => [p, n]));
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
      <span class="meta">${kartlagt ? `${t.heilt} av ${k.nodar.length} kan du` : esc(k.gruppe.namn)}</span></div>
      ${
        k.kartlegg
          ? `<button class="${kartlagt ? "sekundar" : "primar"}" data-kartlegg="${esc(k.id)}">${kartlagt ? "Kartlegg på nytt" : "Kartlegg"}</button>`
          : `<span class="meta">Kartlegging kjem</span>`
      }
    </div>
    <div class="lagkart">
      <svg class="liner" aria-hidden="true"></svg>
      ${lag(k)
        .map((rad, i) => `<div class="lagrad"><span class="steg" aria-hidden="true">${i + 1}</span>${rad.map((n) => nodeKnapp(n, stopp)).join("")}</div>`)
        .join("")}
    </div>
    <p class="meta hint">Det øvst kjem først. Pila viser kva som byggjer på kva.</p>
    ${forklaring()}
    <dialog id="detalj"></dialog>`);
  bind();
  const kantar = reduserte(k.nodar);
  teikn(() => {
    const el = (n) => app.querySelector(`.lagkart [data-node="${CSS.escape(n)}"]`);
    return kantar.map(([p, n]) => ({ fra: el(p), til: el(n) }));
  }, "kurve");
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
  document.getElementById("eksport")?.addEventListener("click", eksportDialog);
  document.getElementById("slett")?.addEventListener("click", slettDialog);
}

// Draw connector lines in the view's SVG layer, and redraw when the layout changes size.
let teiknObs = null;
function teikn(kantar, stil) {
  const flate = app.querySelector(".tankekart, .lagkart");
  const svgEl = flate.querySelector("svg.liner");
  const draw = () => {
    if (!flate.isConnected) return teiknObs?.disconnect();
    const r0 = flate.getBoundingClientRect();
    svgEl.setAttribute("width", r0.width);
    svgEl.setAttribute("height", r0.height);
    const pos = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - r0.left + r.width / 2, y: r.top - r0.top + r.height / 2, top: r.top - r0.top, bot: r.bottom - r0.top };
    };
    svgEl.innerHTML =
      `<defs><marker id="pil" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="pilhovud"/></marker></defs>` +
      kantar()
        .filter((e) => e.fra && e.til)
        .map((e) => {
          const a = pos(e.fra);
          const b = pos(e.til);
          if (stil === "rett") return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="line g-${e.gi}"/>`;
          if (b.top < a.bot) return "";
          const m = (a.bot + b.top) / 2;
          return `<path d="M${a.x} ${a.bot} C${a.x} ${m} ${b.x} ${m} ${b.x} ${b.top - 2}" class="kant" marker-end="url(#pil)"/>`;
        })
        .join("");
  };
  draw();
  teiknObs = new ResizeObserver(draw);
  teiknObs.observe(flate);
  document.fonts?.ready.then(draw);
}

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
