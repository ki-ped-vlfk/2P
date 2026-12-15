// Teacher page: turns pasted result codes into a class summary. Everything stays in this
// tab: nothing is sent, and nothing is stored (no localStorage, no cookies).
import { lesKodar, analyse } from "./klasse.js";
import { lagKode } from "./kode.js";
import { createSession, next, answer } from "./engine.js";

const felt = document.getElementById("kodar");
const ut = document.getElementById("ut");
const tom = document.getElementById("tom");
let bank;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const ETIKETT = { heilt: "Kan", truleg: "Ikkje spurt, truleg kan", delvis: "På veg", ikkje: "Ikkje enno", ukjend: "Ikkje kartlagt" };
const TEIKN = { heilt: "✓", truleg: "✓", delvis: "~", ikkje: "!", ukjend: "" }; // a sign as well as a colour
const prikk = (v, ekstra = "") => `<span class="prikk p-${v}${ekstra}" aria-hidden="true">${TEIKN[v]}</span>`;
const namn = (id) => bank.nodar[id]?.namn ?? id;
const node = (s) => `<span class="merke-node m-${s.verdi}">${prikk(s.verdi)}${esc(namn(s.node))}</span>`;

function vis() {
  const { elevar, feil } = lesKodar(felt.value);
  tom.hidden = !felt.value;
  if (!elevar.length && !feil.length) {
    ut.innerHTML = felt.value.trim() ? `<p class="merknad-feil">Fann ingen kodar. Ein kode startar med 2P.1.</p>` : "";
    return;
  }
  const a = analyse(bank, elevar);
  const feilHtml = feil.length
    ? `<p class="merknad-feil">${feil.length} ${feil.length === 1 ? "kode er" : "kodar er"} ikkje heile: ${feil.map((f) => esc(f.namn)).join(", ")}. Be eleven kopiere på nytt.</p>`
    : "";

  const hjelp = a.hjelp.length
    ? `<ol class="liste">${a.hjelp
        .map((r) => `<li><b>${esc(r.namn)}</b><span class="kva">${r.stopp.slice(0, 3).map(node).join("")}${r.stopp.length > 3 ? `<span class="meta">+${r.stopp.length - 3}</span>` : ""}</span></li>`)
        .join("")}</ol>`
    : `<p>Ingen stoppar på det dei er spurde om.</p>`;
  const rest = [
    a.utanStopp.length ? `<p><strong>Ingen stopp:</strong> ${a.utanStopp.map(esc).join(", ")}</p>` : "",
    a.ikkjeKartlagt.length ? `<p><strong>Ikkje kartlagt:</strong> ${a.ikkjeKartlagt.map(esc).join(", ")}</p>` : "",
  ].join("");

  const felles = a.felles.length
    ? `<ul class="liste">${a.felles
        .slice(0, 8)
        .map(
          (t) => `<li><span class="kva">${esc(namn(t.node))}</span><span class="soyle" aria-hidden="true"><i style="width:${Math.round((100 * t.fast) / a.tal)}%"></i></span>
            <span class="meta tal">${t.fast} av ${a.tal}</span></li>`,
        )
        .join("")}</ul>`
    : `<p>Ingenting enno.</p>`;

  const grupper = a.grupper.length
    ? `<div class="grupper">${a.grupper.map((g) => `<div class="gruppe"><h3>${esc(namn(g.node))}</h3><p>${g.elevar.map(esc).join(", ")}</p></div>`).join("")}</div>`
    : "";

  const matrise = a.tema
    .map(
      (t) => `<details><summary>${esc(t.namn)}<span class="meta">&nbsp;· ${t.fast} av ${a.tal} står fast</span></summary>
        <div class="tabellramme"><table class="matrise"><thead><tr><th></th>${t.nodar.map((n) => `<th scope="col"><span>${esc(namn(n))}</span></th>`).join("")}</tr></thead>
        <tbody>${t.rader
          .map(
            (r) => `<tr><th scope="row">${esc(r.namn)}</th>${r.celler
              .map((c, i) => `<td>${prikk(c, r.trena[i] ? " trena" : "")}<span class="sr">${ETIKETT[c]}${r.trena[i] ? ", ferdig i trenaren" : ""}</span></td>`)
              .join("")}</tr>`,
          )
          .join("")}</tbody></table></div></details>`,
    )
    .join("");

  ut.innerHTML = `${feilHtml}
    <div class="to">
      <section class="bolk"><h2>Hjelp først</h2><p class="meta">Tidleg i kjeda tel mest</p>${hjelp}${rest}</section>
      <section class="bolk"><h2>Ta med alle</h2><p class="meta">Flest står fast her</p>${felles}</section>
    </div>
    ${grupper ? `<section class="bolk"><h2>Same neste steg</h2>${grupper}</section>` : ""}
    <section class="bolk"><h2>Node for node</h2>
      <ul class="forklaring">${["heilt", "truleg", "delvis", "ikkje", "ukjend"].map((k) => `<li>${prikk(k)}${ETIKETT[k]}</li>`).join("")}<li>${prikk("heilt", " trena")}Ferdig i trenaren</li></ul>
      ${matrise}
    </section>
    <div class="knapperad"><button class="sekundar" id="skriv-ut">Skriv ut</button></div>`;
  document.getElementById("skriv-ut").onclick = () => window.print();
}

// A made-up class, so the page can be tried without pupils. Each made-up pupil answers the
// real adaptive mapping with a fixed chance of being right.
function doemeklasse() {
  let fro = 20261215;
  const rng = () => ((fro = (Math.imul(fro, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const tema = bank.tema.slice(0, 3).map((t) => t.id);
  return Array.from({ length: 12 }, (_, i) => {
    const dugleik = 0.35 + 0.6 * rng();
    const s = createSession(bank, tema, { rng });
    let cur;
    while ((cur = next(s))) {
      const rett = rng() < dugleik;
      const idx = cur.q.alternativ.findIndex((x) => !!x.rett === rett);
      answer(s, idx, rng() < 0.75);
    }
    return `Døme ${String.fromCharCode(65 + i)}\t${lagKode(s.status)}`;
  }).join("\n");
}

fetch("data/kartleggar.json")
  .then((r) => r.json())
  .then((b) => {
    bank = b;
    document.getElementById("vis").onclick = vis;
    document.getElementById("doeme").onclick = () => {
      felt.value = doemeklasse();
      vis();
    };
    tom.onclick = () => {
      felt.value = "";
      vis();
      felt.focus();
    };
    // A link like laerar.html#2P.1.… shows one pupil. The fragment never leaves the browser.
    if (location.hash.length > 1) {
      felt.value = decodeURIComponent(location.hash.slice(1));
      history.replaceState(null, "", location.pathname);
      vis();
    }
  })
  .catch(() => {
    ut.innerHTML = `<p class="merknad-feil">Fann ikkje innhaldet. Last sida på nytt.</p>`;
  });
