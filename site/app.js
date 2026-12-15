import { createSession, next, answer, result, overlegg, currentTema } from "./engine.js";

const VERSJON = "0.1.0";
const LAGRING = "kartleggar-2P-siste";
const app = document.getElementById("app");

let bank;
let session;
let valt = null; // chosen alternative (original index) or "veit-ikkje"

// ---------- helpers ----------

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Escape, then turn `code` into <code>. Math stays as $…$ for KaTeX auto-render.
function tekst(s) {
  return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
}

function renderMath(el) {
  if (window.renderMathInElement) {
    window.renderMathInElement(el, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
      ],
      throwOnError: false,
    });
  }
}

function show(html) {
  app.innerHTML = html;
  renderMath(app);
  const h = app.querySelector("h1, h2");
  if (h) {
    h.setAttribute("tabindex", "-1");
    h.focus({ preventScroll: true });
  }
  window.scrollTo({ top: 0 });
}

function temaNamn(id) {
  return bank.tema.find((t) => t.id === id)?.namn ?? id;
}

function nodeNamn(id) {
  return bank.nodar[id]?.namn ?? id;
}

// ---------- start ----------

function startSkjerm() {
  const lagra = lesLagra();
  show(`
    <section class="kort start">
      <h1>Kva kan du i 2P?</h1>
      <p class="ingress">Svar på nokre korte spørsmål. Kartleggaren vel neste spørsmål ut frå svara dine og finn kva du meistrar, og kvar det stoppar opp.</p>
      <fieldset class="temaval">
        <legend>Vel tema</legend>
        ${bank.tema
          .map(
            (t) => `<label class="temaknapp"><input type="checkbox" name="tema" value="${esc(t.id)}" checked>
              <span><strong>${esc(t.namn)}</strong><small>${t.nodar.length} ting å kunne, om lag 5 min</small></span></label>`,
          )
          .join("")}
      </fieldset>
      <div class="knapperad">
        <button class="primar" id="start">Start kartlegginga</button>
        ${lagra ? `<button class="sekundar" id="siste">Sjå siste resultat</button>` : ""}
      </div>
      <p class="merknad-liten">Svara dine blir verande på denne eininga. Ingenting blir sendt nokon stad.</p>
    </section>`);
  document.getElementById("start").onclick = () => {
    const ids = [...app.querySelectorAll('input[name="tema"]:checked')].map((i) => i.value);
    if (!ids.length) return;
    session = createSession(bank, ids);
    sporsmalSkjerm();
  };
  const siste = document.getElementById("siste");
  if (siste) {
    siste.onclick = () => {
      session = createSession(bank, lagra.tema);
      session.status = lagra.status;
      session.svar = lagra.svar;
      resultatSkjerm();
    };
  }
}

// ---------- question ----------

function sporsmalSkjerm() {
  const cur = next(session);
  if (!cur) {
    lagre();
    resultatSkjerm();
    return;
  }
  valt = null;
  const { q, order } = cur;
  const tal = session.svar.length + 1;
  const bokstav = "ABCDE";
  const tabell = q.tabell
    ? `<div class="tabellramme"><table><thead><tr>${q.tabell.hovud.map((c) => `<th>${tekst(c)}</th>`).join("")}</tr></thead>
       <tbody>${q.tabell.rader.map((r) => `<tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${tekst(c)}</th>` : `<td>${tekst(c)}</td>`)).join("")}</tr>`).join("")}</tbody></table></div>`
    : "";
  const kode = q.kode ? `<pre class="kode"><code>${esc(q.kode)}</code></pre>` : "";
  show(`
    <section class="kort sporsmal">
      <div class="status meta">
        <span>${esc(temaNamn(currentTema(session)))}</span>
        <span>Spørsmål ${tal}</span>
      </div>
      <h2 class="stamme">${tekst(q.stamme)}</h2>
      ${tabell}${kode}
      <div class="alternativ" role="radiogroup" aria-label="Svaralternativ">
        ${order
          .map(
            (i, k) => `<button class="alt" role="radio" aria-checked="false" data-i="${i}">
              <span class="bokstav">${bokstav[k]}</span><span class="alt-tekst">${tekst(q.alternativ[i].tekst)}</span></button>`,
          )
          .join("")}
        <button class="alt veit-ikkje" role="radio" aria-checked="false" data-i="veit-ikkje"><span class="alt-tekst">Eg veit ikkje</span></button>
      </div>
      <div class="sikkerheit" hidden>
        <p>Kor sikker er du?</p>
        <div class="knapperad">
          <button class="primar" data-sikker="1">Eg er sikker</button>
          <button class="sekundar" data-sikker="0">Eg gjetta</button>
        </div>
      </div>
    </section>`);

  const sikkerheit = app.querySelector(".sikkerheit");
  app.querySelectorAll(".alt").forEach((b) => {
    b.onclick = () => {
      app.querySelectorAll(".alt").forEach((x) => x.setAttribute("aria-checked", "false"));
      b.setAttribute("aria-checked", "true");
      valt = b.dataset.i;
      if (valt === "veit-ikkje") {
        svar(null, false);
      } else {
        sikkerheit.hidden = false;
        sikkerheit.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    };
  });
  app.querySelectorAll("[data-sikker]").forEach((b) => {
    b.onclick = () => svar(Number(valt), b.dataset.sikker === "1");
  });
}

function svar(altIndex, sikker) {
  answer(session, altIndex, sikker);
  sporsmalSkjerm();
}

// ---------- result ----------

const ETIKETT = { heilt: "Kan", delvis: "Delvis", ikkje: "Ikkje enno", ukjend: "Ikkje testa" };

function resultatSkjerm() {
  const r = result(session);
  const bar = (tal) => {
    const sum = tal.heilt + tal.delvis + tal.ikkje + tal.ukjend || 1;
    return ["heilt", "delvis", "ikkje", "ukjend"]
      .filter((k) => tal[k])
      .map((k) => `<span class="seg seg-${k}" style="flex:${tal[k] / sum}" title="${ETIKETT[k]}: ${tal[k]}"></span>`)
      .join("");
  };
  const temaRader = r.tema
    .map(
      (t) => `<li class="temarad">
        <div class="temarad-topp"><strong>${esc(t.namn)}</strong>
          <span class="meta">${t.tal.heilt} av ${t.nodar.length} kan du</span></div>
        <div class="bar" role="img" aria-label="${["heilt", "delvis", "ikkje", "ukjend"].map((k) => `${ETIKETT[k]}: ${t.tal[k]}`).join(", ")}">${bar(t.tal)}</div>
        <details><summary>Sjå alle (${t.nodar.length})</summary>
          <ul class="nodeliste">${t.nodar
            .map((n) => `<li><span class="prikk prikk-${n.verdi ?? "ukjend"}"></span>${esc(nodeNamn(n.id))}<span class="etikett">${n.kjelde === "utleidd" ? "Kan (ut frå andre svar)" : ETIKETT[n.verdi ?? "ukjend"]}</span></li>`)
            .join("")}</ul></details>
      </li>`,
    )
    .join("");

  const stopp = r.stopp.slice(0, 3);
  const stoppKort = stopp.length
    ? stopp
        .map((s) => {
          const n = bank.nodar[s.node];
          return `<article class="stopp stopp-${s.verdi}">
            <h3>${esc(n.namn)}</h3>
            <p class="meta">${s.verdi === "ikkje" ? "Her stoppar det" : "Nesten der"}</p>
            ${s.misoppfatning ? `<p><strong>Svaret ditt tyder på at du tenkjer:</strong> ${tekst(s.misoppfatning)}</p>` : ""}
            <p><strong>Slik heng det saman:</strong> ${tekst(n.tekst_elev)}</p>
            ${n.doeme ? `<p class="doeme"><strong>Døme:</strong> ${tekst(n.doeme)}</p>` : ""}
          </article>`;
        })
        .join("")
    : `<p>Du stoppa ikkje opp nokon stad i desse tema. Bra jobba!</p>`;

  const kan = r.kan.filter((k) => bank.nodar[k.node]?.klynge !== "forkunnskap");
  const svarliste = r.svar
    .map((s) => {
      const q = bank.sporsmal.find((x) => x.id === s.id);
      const dittSvar = s.altIndex == null ? "Eg veit ikkje" : q.alternativ[s.altIndex].tekst;
      return `<li class="${s.rett ? "rett" : "gale"}">
        <p class="svar-stamme">${tekst(q.stamme)}</p>
        <p><strong>${s.rett ? "Rett" : "Ikkje rett"}:</strong> ${tekst(dittSvar)}${s.rett ? "" : `. Rett svar: ${tekst(q.alternativ.find((a) => a.rett).tekst)}`}</p>
        <p class="forklaring">${tekst(q.forklaring)}</p>
      </li>`;
    })
    .join("");

  show(`
    <section class="kort resultat">
      <h1>Resultatet ditt</h1>
      <p class="ingress">Du svarte på ${r.svar.length} spørsmål.</p>
      <ul class="temaliste">${temaRader}</ul>
      <ul class="forklaring-fargar">${["heilt", "delvis", "ikkje", "ukjend"].map((k) => `<li><span class="prikk prikk-${k}"></span>${ETIKETT[k]}</li>`).join("")}</ul>
    </section>
    <section class="kort">
      <h2>Gjer dette no</h2>
      ${stoppKort}
    </section>
    ${
      kan.length
        ? `<section class="kort"><h2>Dette kan du</h2><ul class="piller">${kan
            .map((k) => `<li>${esc(nodeNamn(k.node))}</li>`)
            .join("")}</ul></section>`
        : ""
    }
    <section class="kort">
      <details><summary><h2 class="inline">Sjå svara dine</h2></summary><ol class="svarliste">${svarliste}</ol></details>
    </section>
    <section class="kort">
      <h2>Ta med resultatet vidare</h2>
      <p>Last ned fila og opne ho i fagkartet for 2P under «Eigenvurdering». Om nedlastinga ikkje verkar, kopier innhaldet og lagra det som ei .json-fil. Fila har ikkje namnet ditt i seg.</p>
      <div class="knapperad">
        <button class="primar" id="last-ned">Last ned til fagkartet</button>
        <button class="sekundar" id="kopier">Kopier fila</button>
        <button class="sekundar" id="pa-nytt">Ta kartlegginga på nytt</button>
      </div>
    </section>`);

  document.getElementById("last-ned").onclick = lastNed;
  document.getElementById("kopier").onclick = async (e) => {
    const b = e.currentTarget;
    try {
      await navigator.clipboard.writeText(JSON.stringify(overlegg(session, new Date(), VERSJON), null, 2));
      b.textContent = "Kopiert";
    } catch {
      b.textContent = "Kunne ikkje kopiere";
    }
  };
  document.getElementById("pa-nytt").onclick = startSkjerm;
}

function lastNed() {
  const data = overlegg(session, new Date(), VERSJON);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `2P-eigenvurdering-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- storage (this device only) ----------

function lagre() {
  try {
    localStorage.setItem(LAGRING, JSON.stringify({ tema: session.temaQueue, status: session.status, svar: session.svar, tid: Date.now() }));
  } catch {
    /* private mode or storage full: the result is still shown */
  }
}

function lesLagra() {
  try {
    const d = JSON.parse(localStorage.getItem(LAGRING) ?? "null");
    return d && Array.isArray(d.tema) && d.status ? d : null;
  } catch {
    return null;
  }
}

// ---------- boot ----------

fetch("data/kartleggar.json")
  .then((r) => r.json())
  .then((b) => {
    bank = b;
    startSkjerm();
  })
  .catch(() => {
    app.innerHTML = `<section class="kort"><h1>Noko gjekk gale</h1><p>Fann ikkje spørsmåla. Prøv å laste sida på nytt.</p></section>`;
  });
