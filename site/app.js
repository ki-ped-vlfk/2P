import { createSession, next, answer, result, overlegg, currentTema, scope } from "./engine.js";
import { IKON } from "./ikon.js";

const VERSJON = "0.3.0";
const LAGRING = "kartleggar-2P-status";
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
  app.innerHTML = html;
  renderMath(app);
  const h = app.querySelector("h1, h2");
  if (h && focus) {
    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }
  window.scrollTo({ top: 0 });
}

const ETIKETT = { heilt: "Kan", delvis: "Delvis", ikkje: "Øv på", ukjend: "Ikkje kartlagt" };
const temaNamn = (id) => bank.tema.find((t) => t.id === id)?.namn ?? id;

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
const FARGE = { havbla: "var(--t-havbla)", molte: "var(--t-molte-text)", lyng: "var(--t-lyng)", tare: "var(--t-tare)" };

function klyngjer() {
  return bank.kartgrupper.flatMap((g) => g.klyngjer.map((k) => ({ ...k, gruppe: g })));
}

function teljing(nodar) {
  const t = { heilt: 0, delvis: 0, ikkje: 0, ukjend: 0 };
  for (const n of nodar) t[lagra.status[n]?.verdi ?? "ukjend"]++;
  return t;
}

function bar(t) {
  const sum = t.heilt + t.delvis + t.ikkje + t.ukjend || 1;
  return `<span class="minibar" aria-hidden="true">${["heilt", "delvis", "ikkje", "ukjend"]
    .filter((k) => t[k])
    .map((k) => `<span class="seg-${k}" style="flex:${t[k] / sum}"></span>`)
    .join("")}</span>`;
}

function nodeKnapp(id, stopp = []) {
  const st = lagra.status[id]?.verdi ?? "ukjend";
  const her = stopp.includes(id) ? " start-her" : "";
  return `<button class="node node-${st}${her}" data-node="${esc(id)}"><span class="prikk prikk-${st}" aria-hidden="true"></span>${esc(bank.nodar[id].namn)}<span class="sr">, ${ETIKETT[st]}</span></button>`;
}

function stoppunkt() {
  return result(samla()).stopp.slice(0, 3).map((x) => x.node);
}

function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (session) return;
  if (klyngjer().some((k) => k.id === id)) klyngeSkjerm(id);
  else oversikt();
}

function oversikt() {
  const stopp = stoppunkt();
  const harResultat = Object.keys(lagra.status).length > 0;
  const boblar = klyngjer()
    .map((k, i) => {
      const t = teljing(k.nodar);
      const kartlagt = t.ukjend < k.nodar.length;
      return `<a class="boble" href="#${esc(k.id)}" style="grid-area:${RING[i]};--g:${FARGE[k.gruppe.farge] ?? "var(--t-accent)"}" data-boble>
        <span class="ikon">${IKON[k.id] ?? ""}</span>
        <span class="boble-namn">${esc(k.namn)}</span>
        ${kartlagt ? bar(t) : `<span class="meta">${k.nodar.length} ting</span>`}
      </a>`;
    })
    .join("");

  const startHer = stopp.length
    ? `<div class="start-her-band"><h2>${nyttResultat ? "Ferdig. Start her" : "Start her"}</h2>
        <div class="nodar">${stopp.map((n) => nodeKnapp(n, stopp)).join("")}</div></div>`
    : nyttResultat
      ? `<div class="start-her-band"><h2>Ferdig. Du stoppa ikkje nokon stad</h2></div>`
      : "";

  show(
    `<div class="tankekart">
      <svg class="liner" aria-hidden="true"></svg>
      <div class="hub" data-hub>
        <span class="hub-tittel">2P</span>
        <button class="primar liten" data-kartlegg="alle">Kartlegg meg</button>
      </div>
      ${boblar}
    </div>
    ${startHer}
    <div class="fot">
      <ul class="forklaring-fargar">${["heilt", "delvis", "ikkje", "ukjend"]
        .map((k) => `<li><span class="prikk prikk-${k}"></span>${ETIKETT[k]}</li>`)
        .join("")}</ul>
      ${harResultat ? `<button class="lenkje" id="eksport">Til fagkartet</button>` : ""}
    </div>
    <h1 class="sr">Matematikk 2P</h1>
    <dialog id="detalj"></dialog>`,
    nyttResultat,
  );
  nyttResultat = false;
  bind(stopp);
  teikn(() => {
    const kart = app.querySelector(".tankekart");
    const hub = kart.querySelector("[data-hub]");
    return [...kart.querySelectorAll("[data-boble]")].map((b) => ({ fra: hub, til: b, farge: b.style.getPropertyValue("--g") }));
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
  const naar = (fra, mal, seen = new Set()) =>
    pre(fra).some((p) => p === mal || (!seen.has(p) && (seen.add(p), naar(p, mal, seen))));
  return nodar.flatMap((n) => pre(n).filter((p) => !pre(n).some((q) => q !== p && naar(q, p))).map((p) => [p, n]));
}

function klyngeSkjerm(id) {
  const k = klyngjer().find((x) => x.id === id);
  const stopp = stoppunkt();
  const t = teljing(k.nodar);
  const kartlagt = t.ukjend < k.nodar.length;
  show(`
    <a class="tilbake" href="#">← Heile kartet</a>
    <div class="klynge-topp" style="--g:${FARGE[k.gruppe.farge] ?? "var(--t-accent)"}">
      <span class="ikon">${IKON[k.id] ?? ""}</span>
      <div><h1>${esc(k.namn)}</h1>
      ${kartlagt ? `<span class="meta">${t.heilt} av ${k.nodar.length} kan du</span>` : `<span class="meta">${esc(k.gruppe.namn)}</span>`}</div>
      ${
        k.kartlegg
          ? `<button class="${kartlagt ? "sekundar" : "primar"}" data-kartlegg="${esc(k.id)}">${kartlagt ? "Kartlegg på nytt" : "Kartlegg"}</button>`
          : `<span class="meta snart">Kartlegging kjem</span>`
      }
    </div>
    <div class="lagkart">
      <svg class="liner" aria-hidden="true"></svg>
      ${lag(k)
        .map((rad) => `<div class="lagrad">${rad.map((n) => nodeKnapp(n, stopp)).join("")}</div>`)
        .join("")}
    </div>
    <p class="meta hint">Pila viser kva som byggjer på kva.</p>
    <dialog id="detalj"></dialog>`);
  bind(stopp);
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
}

// Draw connector lines in the view's SVG layer, and redraw when the layout changes size.
let teiknObs = null;
function teikn(kantar, stil) {
  teiknObs?.disconnect();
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
      `<defs><marker id="pil" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="var(--t-border-strong)"/></marker></defs>` +
      kantar()
        .filter((e) => e.fra && e.til)
        .map((e) => {
          const a = pos(e.fra);
          const b = pos(e.til);
          if (stil === "rett") return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${e.farge || "var(--t-border-strong)"}" stroke-width="2" opacity=".55"/>`;
          if (b.top < a.bot) return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="var(--t-border-strong)" stroke-width="1.5" stroke-dasharray="3 3"/>`;
          const y1 = a.bot;
          const y2 = b.top - 2;
          const m = (y1 + y2) / 2;
          return `<path d="M${a.x} ${y1} C${a.x} ${m} ${b.x} ${m} ${b.x} ${y2}" stroke="var(--t-border-strong)" stroke-width="1.5" fill="none" marker-end="url(#pil)"/>`;
        })
        .join("");
  };
  draw();
  teiknObs = new ResizeObserver(draw);
  teiknObs.observe(flate);
  document.fonts?.ready.then(draw);
}

function lukkbar(d) {
  d.querySelector(".lukk").onclick = () => d.close();
  d.onclick = (e) => {
    if (e.target === d) d.close();
  };
}

function visNode(id) {
  const n = bank.nodar[id];
  const st = lagra.status[id];
  const verdi = st?.verdi ?? "ukjend";
  const svar = lagra.svar.filter((x) => x.node === id);
  const d = document.getElementById("detalj");
  d.innerHTML = `
    <div class="dialog-topp">
      <h2>${esc(n.namn)}</h2>
      <button class="lukk" aria-label="Lukk">×</button>
    </div>
    <p class="status-merke"><span class="prikk prikk-${verdi}"></span>${ETIKETT[verdi]}${st?.kjelde === "utleidd" ? ", ut frå andre svar" : ""}</p>
    <p>${tekst(n.tekst_elev)}</p>
    ${st?.misoppfatning ? `<div class="merknad"><strong>Svaret ditt tyda på:</strong> ${tekst(st.misoppfatning)}</div>` : ""}
    ${n.doeme ? `<details><summary>Døme</summary><p>${tekst(n.doeme)}</p></details>` : ""}
    ${
      svar.length
        ? `<details><summary>Svara dine (${svar.length})</summary>${svar
            .map((x) => {
              const q = bank.sporsmal.find((s) => s.id === x.id);
              return `<div class="svar ${x.rett ? "rett" : "gale"}"><p>${tekst(q.stamme)}</p>
                <p><strong>${x.rett ? "✓ Rett" : "Rett svar"}:</strong> ${tekst(q.alternativ.find((a) => a.rett).tekst)}</p>
                <p class="forklaring">${tekst(q.forklaring)}</p></div>`;
            })
            .join("")}</details>`
        : ""
    }`;
  renderMath(d);
  lukkbar(d);
  d.showModal();
}

function eksportDialog() {
  const data = JSON.stringify(overlegg(samla(), new Date(), VERSJON), null, 2);
  const d = document.getElementById("detalj");
  d.innerHTML = `
    <div class="dialog-topp"><h2>Til fagkartet</h2><button class="lukk" aria-label="Lukk">×</button></div>
    <p>Opne fila i fagkartet for 2P under «Eigenvurdering». Namnet ditt er ikkje med.</p>
    <div class="knapperad">
      <button class="primar" id="last-ned">Last ned fil</button>
      <button class="sekundar" id="kopier">Kopier</button>
    </div>`;
  lukkbar(d);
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
  d.showModal();
}

// ---------- question ----------

function sporsmalSkjerm() {
  const cur = next(session);
  if (!cur) {
    ferdig();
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
    <section class="kort sporsmal">
      <div class="status meta">
        <span>${esc(temaNamn(currentTema(session)))}, spørsmål ${session.svar.length + 1}</span>
        <button class="lenkje" id="avbryt">Avbryt</button>
      </div>
      <h2 class="stamme">${tekst(q.stamme)}</h2>
      ${tabell}${kode}
      <div class="alternativ" role="radiogroup" aria-label="Svaralternativ">
        ${order
          .map(
            (i, k) => `<button class="alt" role="radio" aria-checked="false" data-i="${i}">
              <span class="bokstav">${bokstav[k]}</span><span>${tekst(q.alternativ[i].tekst)}</span></button>`,
          )
          .join("")}
        <button class="alt veit-ikkje" role="radio" aria-checked="false" data-i="veit-ikkje"><span>Veit ikkje</span></button>
      </div>
      <div class="sikkerheit" hidden>
        <button class="primar" data-sikker="1">Sikker</button>
        <button class="sekundar" data-sikker="0">Gjetta</button>
      </div>
    </section>`);

  let valt = null;
  const sikkerheit = app.querySelector(".sikkerheit");
  app.querySelectorAll(".alt").forEach((b) => {
    b.onclick = () => {
      app.querySelectorAll(".alt").forEach((x) => x.setAttribute("aria-checked", "false"));
      b.setAttribute("aria-checked", "true");
      valt = b.dataset.i;
      if (valt === "veit-ikkje") return svar(null, false);
      sikkerheit.hidden = false;
      sikkerheit.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
  });
  app.querySelectorAll("[data-sikker]").forEach((b) => (b.onclick = () => svar(Number(valt), b.dataset.sikker === "1")));
  document.getElementById("avbryt").onclick = () => {
    session = null;
    route();
  };
}

function svar(altIndex, sikker) {
  answer(session, altIndex, sikker);
  sporsmalSkjerm();
}

// Merge this mapping into the saved results: the topics it covered are replaced.
function ferdig() {
  const dekte = new Set(session.temaQueue.flatMap((t) => [...scope(session, t), ...bank.tema.find((x) => x.id === t).nodar]));
  for (const n of dekte) delete lagra.status[n];
  for (const [n, st] of Object.entries(session.status)) lagra.status[n] = st;
  lagra.svar = [...lagra.svar.filter((x) => !dekte.has(x.node)), ...session.svar];
  lagre();
  session = null;
  nyttResultat = true;
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  oversikt();
}

// ---------- storage (this device only) ----------

function lagre() {
  try {
    localStorage.setItem(LAGRING, JSON.stringify({ ...lagra, tid: Date.now() }));
  } catch {
    /* private mode or full storage: results still show this visit */
  }
}

function les() {
  try {
    const d = JSON.parse(localStorage.getItem(LAGRING) ?? "null");
    if (d && typeof d.status === "object" && d.status && Array.isArray(d.svar)) return { status: d.status, svar: d.svar };
  } catch {
    /* ignore */
  }
  return { status: {}, svar: [] };
}

// ---------- boot ----------

fetch("data/kartleggar.json")
  .then((r) => r.json())
  .then((b) => {
    bank = b;
    lagra = les();
    window.addEventListener("hashchange", route);
    route();
  })
  .catch(() => {
    app.innerHTML = `<section class="kort"><h1>Noko gjekk gale</h1><p>Fann ikkje innhaldet. Last sida på nytt.</p></section>`;
  });
