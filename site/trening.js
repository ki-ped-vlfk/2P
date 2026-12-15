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
