// Pure helpers for the exam trainer. No DOM, so they can be tested with node --test.

// Where training on a node starts, from its status in the mapping.
export function startsteg(verdi) {
  if (verdi === "heilt" || verdi === "truleg") return "fusjon";
  if (verdi === "delvis") return "generalisering";
  return "kontrast";
}

// The ordered steps for one node: contrast and generalization per critical aspect, then fusion.
export function stegFor(tema, node) {
  const steg = [];
  for (const s of tema.sett.filter((x) => x.node === node)) {
    steg.push({ type: "kontrast", aspekt: s.aspekt });
    steg.push({ type: "generalisering", aspekt: s.aspekt });
  }
  if (tema.fusjon.some((f) => f.node === node)) steg.push({ type: "fusjon" });
  return steg;
}

// Index of the first step of the given type (or for the given aspect), else 0.
export function finnSteg(steg, type, aspekt) {
  const i = steg.findIndex((s) => s.type === type && (!aspekt || s.aspekt === aspekt));
  return i < 0 ? 0 : i;
}

// The node that owns an aspect, so a wrong answer can send the pupil to its contrast pair.
export function nodeForAspekt(tema, aspekt) {
  return tema.aspekt.find((a) => a.id === aspekt)?.node ?? null;
}

// In "what do you need?": done when every fact is picked and no noise is.
export function faktaVurdering(tekst, valde) {
  let manglar = 0;
  let stoy = 0;
  tekst.forEach((seg, i) => {
    if (seg.rolle === "fakta" && !valde.has(i)) manglar += 1;
    if (seg.rolle === "stoy" && valde.has(i)) stoy += 1;
  });
  return { manglar, stoy, ferdig: manglar === 0 && stoy === 0 };
}

// A node is done in the trainer when every fusion task for it is solved.
export function nodeFerdig(tema, node, framgang) {
  const fus = tema.fusjon.filter((f) => f.node === node);
  return fus.length > 0 && fus.every((f) => framgang.fusjon?.[f.id]);
}

const RANG = { ikkje: 0, delvis: 1, ukjend: 2, truleg: 3, heilt: 4 };

// The few next things to show on the start page, so the pupil never has to pick from the whole subject.
// Sub-skills: the one in progress first, then by mapping status (practise, partly, unmapped, known);
// ties keep the bank order, which follows the prerequisites. One slot goes to a large task if any is unsolved.
export function forslag(bank, status, framgang, maks = 3) {
  const nodar = [];
  bank.tema.forEach((tema) => {
    for (const node of tema.nodar) {
      if (!stegFor(tema, node).length || nodeFerdig(tema, node, framgang)) continue;
      const verdi = status(node);
      nodar.push({ slag: "node", tema: tema.id, node, verdi, rang: node === framgang.sist ? -1 : (RANG[verdi] ?? 2), i: nodar.length });
    }
  });
  nodar.sort((a, b) => a.rang - b.rang || a.i - b.i);
  const stor = bank.tema.flatMap((t) => t.store.map((s) => ({ slag: "stor", tema: t.id, id: s.id, del: s.del }))).find((s) => !framgang.stor?.[s.id]);
  const plass = stor ? maks - 1 : maks;
  const ut = nodar.slice(0, plass).map(({ slag, tema, node, verdi }) => ({ slag, tema, node, verdi }));
  if (stor) ut.push(stor);
  return ut;
}

// What the map and the trainer show for a node: the mapping result, lifted by practice done after it.
// kart: { verdi, kjelde, tid } from the mapper (or undefined); oving: { v: "paveg" | "ovd", tid } from the trainer.
// "ovd" (practised) is its own status: only the mapping can say "heilt", and only the mapping is exported.
export function synleg(kart, oving) {
  const verdi = kart?.verdi ?? "ukjend";
  if (verdi === "heilt" || !oving) return verdi;
  // A mapping that tested the node after the practice is the newer evidence.
  if (kart?.kjelde === "testa" && (kart.tid ?? 0) > (oving.tid ?? 0)) return verdi;
  if (oving.v === "ovd") return "ovd";
  if (oving.v === "paveg" && (verdi === "ikkje" || verdi === "ukjend")) return "delvis";
  return verdi;
}

// The practice mark for a node after the pupil's progress changed: "ovd" when every fusion task is solved,
// "paveg" once the contrast and generalization steps are behind them. Never moves backwards.
export function ovingsmerke(tema, node, framgang, naaddFusjon) {
  const gammal = framgang.node?.[node]?.v;
  if (nodeFerdig(tema, node, framgang)) return "ovd";
  if (gammal) return gammal;
  return naaddFusjon ? "paveg" : null;
}
