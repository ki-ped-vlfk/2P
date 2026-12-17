// Class summary for the teacher page. Pure functions, no DOM, nothing is stored or sent.

import { KODEMONSTER, lesKode } from "./kode.js";

// Reads every result code in pasted text. A name on the same line as a code, or alone on
// the line just above it, becomes the label. Pupils without a name are numbered.
export function lesKodar(tekst) {
  const elevar = [];
  const feil = [];
  let over = "";
  let utanNamn = 0;
  for (const linje of String(tekst).split(/\r?\n/)) {
    const kodar = linje.match(KODEMONSTER) ?? [];
    const rest = linje.replace(KODEMONSTER, " ").replace(/^[\s:;,|.–-]+|[\s:;,|.–-]+$/g, "").replace(/\s+/g, " ");
    if (!kodar.length) {
      if (linje.trim()) over = rest;
      continue;
    }
    for (const kode of kodar) {
      const namn = rest || over || `Elev ${++utanNamn}`;
      try {
        elevar.push({ namn, kode, ...lesKode(kode) });
      } catch (e) {
        feil.push({ namn, grunn: e.message });
      }
    }
    over = "";
  }
  // The same pupil twice: keep the newest code (the last one when the dates are equal).
  const siste = new Map();
  for (const e of elevar) {
    const f = siste.get(e.namn);
    if (!f || e.dato >= f.dato) siste.set(e.namn, e);
  }
  return { elevar: [...siste.values()], feil };
}

function forfedrar(bank, node, set = new Set()) {
  for (const p of bank.nodar[node]?.pre ?? []) {
    if (!set.has(p)) {
      set.add(p);
      forfedrar(bank, p, set);
    }
  }
  return set;
}

const fast = (st) => st?.verdi === "ikkje" || st?.verdi === "delvis";
const maalt = (st) => !!st && st.kjelde === "testa";

// Stop points for one pupil: measured nodes that fail while their own prerequisites do not.
// Wrong and sure first, then early in the chain first.
export function stoppunkt(bank, status) {
  const vekt = (st) => (st.verdi === "ikkje" ? (st.sikker ? 0 : 1) : 2);
  return Object.entries(status)
    .filter(([n, st]) => bank.nodar[n] && fast(st))
    .filter(([n]) => !(bank.nodar[n].pre ?? []).some((p) => status[p]?.verdi === "ikkje"))
    .map(([n, st]) => ({ node: n, verdi: st.verdi, sikker: !!st.sikker, djupn: forfedrar(bank, n).size }))
    .sort((a, b) => vekt(a) - vekt(b) || a.djupn - b.djupn || a.node.localeCompare(b.node));
}

// Everything the teacher page shows. Only measured results count: inferred nodes
// ("truleg") are neither a problem nor a proof.
export function analyse(bank, elevar) {
  const rader = elevar.map((e) => {
    const stopp = stoppunkt(bank, e.status);
    // Gaps early in the chain weigh most: everything later builds on them.
    const poeng = stopp.reduce((sum, s) => sum + (s.verdi === "ikkje" ? 2 : 1) / (1 + s.djupn), 0);
    const kartlagt = Object.entries(e.status).filter(([n, st]) => bank.nodar[n] && maalt(st)).length;
    return { namn: e.namn, dato: e.dato, status: e.status, trena: e.trena, stopp, poeng, kartlagt };
  });

  const hjelp = rader
    .filter((r) => r.stopp.length)
    .sort((a, b) => b.poeng - a.poeng || a.namn.localeCompare(b.namn, "nn"));
  const utanStopp = rader.filter((r) => !r.stopp.length && r.kartlagt > 0).map((r) => r.namn);
  const ikkjeKartlagt = rader.filter((r) => r.kartlagt === 0).map((r) => r.namn);

  const teljar = {};
  for (const r of rader) {
    for (const [n, st] of Object.entries(r.status)) {
      if (!bank.nodar[n] || !maalt(st)) continue;
      const t = (teljar[n] ??= { node: n, fast: 0, ikkje: 0, maalt: 0 });
      t.maalt++;
      if (fast(st)) t.fast++;
      if (st.verdi === "ikkje") t.ikkje++;
    }
  }
  const felles = Object.values(teljar)
    .filter((t) => t.fast > 0)
    .sort((a, b) => b.fast - a.fast || b.ikkje - a.ikkje || a.node.localeCompare(b.node));

  // Groups: pupils whose first stop point is the same node have the same next step.
  const perNode = new Map();
  for (const r of hjelp) {
    const n = r.stopp[0].node;
    if (!perNode.has(n)) perNode.set(n, []);
    perNode.get(n).push(r.namn);
  }
  const grupper = [...perNode.entries()]
    .map(([node, namn]) => ({ node, elevar: namn }))
    .sort((a, b) => b.elevar.length - a.elevar.length || a.node.localeCompare(b.node));

  const tema = bank.tema
    .map((t) => ({
      id: t.id,
      namn: t.namn,
      nodar: t.nodar,
      rader: rader.map((r) => ({ namn: r.namn, celler: t.nodar.map((n) => r.status[n]?.verdi ?? "ukjend"), trena: t.nodar.map((n) => r.trena.includes(n)) })),
      fast: rader.filter((r) => t.nodar.some((n) => fast(r.status[n]))).length,
    }))
    .filter((t) => t.rader.some((r) => r.celler.some((c) => c !== "ukjend")));

  return { tal: rader.length, hjelp, utanStopp, ikkjeKartlagt, felles, grupper, tema };
}
