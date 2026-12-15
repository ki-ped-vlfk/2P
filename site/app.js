import { createSession, next, answer, result, overlegg, currentTema, scope } from "./engine.js";

const VERSJON = "0.2.0";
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

function kartSkjerm() {
  const r = result(samla());
  const stopp = r.stopp.slice(0, 3).map((x) => x.node);
  const harResultat = Object.keys(lagra.status).length > 0;

  const nodeKnapp = (id) => {
    const st = lagra.status[id]?.verdi ?? "ukjend";
    const her = stopp.includes(id) ? " start-her" : "";
    return `<li><button class="node node-${st}${her}" data-node="${esc(id)}">
      <span class="prikk prikk-${st}" aria-hidden="true"></span>${esc(bank.nodar[id].namn)}<span class="sr">, ${ETIKETT[st]}</span></button></li>`;
  };

  const grupper = bank.kartgrupper
    .map(
      (g) => `<section class="gruppe">
      <h2>${esc(g.namn)}</h2>
      ${g.klyngjer
        .map((k) => {
          const kan = k.nodar.filter((n) => lagra.status[n]?.verdi === "heilt").length;
          const kartlagt = k.nodar.some((n) => lagra.status[n]);
          return `<div class="klynge">
            <div class="klynge-topp">
              <h3>${esc(k.namn)}</h3>
              ${kartlagt ? `<span class="meta">${kan} av ${k.nodar.length}</span>` : ""}
              ${
                k.kartlegg
                  ? `<button class="sekundar liten" data-kartlegg="${esc(k.id)}">${kartlagt ? "Kartlegg på nytt" : "Kartlegg"}</button>`
                  : `<span class="meta snart">Kartlegging kjem</span>`
              }
            </div>
            <ol class="nodar">${k.nodar.map(nodeKnapp).join("")}</ol>
          </div>`;
        })
        .join("")}
    </section>`,
    )
    .join("");

  const startHer = stopp.length
    ? `<div class="start-her-band">
        <h2>${nyttResultat ? "Ferdig. Start her" : "Start her"}</h2>
        <ol class="nodar">${stopp.map(nodeKnapp).join("")}</ol>
      </div>`
    : nyttResultat
      ? `<div class="start-her-band"><h2>Ferdig. Du stoppa ikkje nokon stad</h2></div>`
      : "";

  show(
    `
    <div class="kart-topp">
      <h1>Matematikk 2P</h1>
      <p class="ingress">Det alle må kunne. Trykk på ein ting for å sjå kva det er.</p>
      <div class="knapperad">
        <button class="primar" data-kartlegg="alle">Kartlegg meg</button>
        ${harResultat ? `<button class="sekundar" id="eksport">Til fagkartet</button>` : ""}
      </div>
      <ul class="forklaring-fargar">${["heilt", "delvis", "ikkje", "ukjend"]
        .map((k) => `<li><span class="prikk prikk-${k}"></span>${ETIKETT[k]}</li>`)
        .join("")}</ul>
    </div>
    ${startHer}
    ${grupper}
    <dialog id="detalj"></dialog>`,
    nyttResultat,
  );
  nyttResultat = false;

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
    kartSkjerm();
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
  kartSkjerm();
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
    kartSkjerm();
  })
  .catch(() => {
    app.innerHTML = `<section class="kort"><h1>Noko gjekk gale</h1><p>Fann ikkje innhaldet. Last sida på nytt.</p></section>`;
  });
