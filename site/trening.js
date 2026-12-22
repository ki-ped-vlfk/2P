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

// ---------- a whole Del 1 ----------

// Topics that fill most of Del 1 on the exam get two tasks in a full set.
const DEL1_TUNGE = ["prosent", "statistikk", "personleg-okonomi", "geometri"];

function stokka(liste, rnd) {
  const ut = [...liste];
  for (let i = ut.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [ut[i], ut[j]] = [ut[j], ut[i]];
  }
  return ut;
}

// Pick the tasks for one Del 1 set: ids of Del 1 fusion tasks, in bank order.
// Every topic gets one slot and the heavy topics a second one; a short set takes the first `n` slots,
// so it holds the heavy topics and a random pick of the rest. Inside a topic, tasks the pupil has not
// solved or met in an earlier set come first.
export function del1sett(bank, framgang, n = 12, rnd = Math.random) {
  const medDel1 = bank.tema.filter((t) => t.fusjon.some((f) => f.del === 1));
  const tunge = medDel1.filter((t) => DEL1_TUNGE.includes(t.id));
  const lette = medDel1.filter((t) => !DEL1_TUNGE.includes(t.id));
  const plassar = [...stokka(tunge, rnd), ...stokka(lette, rnd), ...stokka(tunge, rnd)].slice(0, n);
  const sett = new Set(framgang.del1?.sett ?? []);
  const valde = new Set();
  for (const tema of plassar) {
    const rang = (f) => (framgang.fusjon?.[f.id] ? 2 : sett.has(f.id) ? 1 : 0);
    const kandidatar = stokka(tema.fusjon.filter((f) => f.del === 1 && !valde.has(f.id)), rnd).sort((a, b) => rang(a) - rang(b));
    if (kandidatar.length) valde.add(kandidatar[0].id);
  }
  return bank.tema.flatMap((t) => t.fusjon.filter((f) => valde.has(f.id)).map((f) => f.id));
}

// The result of a set: the score, the score per topic and the tasks that were wrong or left open.
export function del1resultat(bank, ids, svar) {
  const perTema = [];
  const feil = [];
  let rette = 0;
  for (const tema of bank.tema) {
    const oppg = tema.fusjon.filter((f) => ids.includes(f.id));
    if (!oppg.length) continue;
    const ok = oppg.filter((q) => q.alternativ[svar[q.id]]?.rett === true);
    rette += ok.length;
    perTema.push({ id: tema.id, namn: tema.namn, rette: ok.length, total: oppg.length });
    feil.push(...oppg.filter((q) => !ok.includes(q)));
  }
  return { rette, total: ids.length, perTema, feil };
}

// ---------- number answers ----------

// Read what the pupil typed: decimal comma or point, spaces as thousands separators, a typographic minus.
export function lesTal(tekst) {
  const s = String(tekst ?? "").trim().replace(/[\s  ]/g, "").replace("−", "-").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return Number(s);
}

// A typed value is right when it equals the answer at the number of decimals the answer is given with.
function likt(verdi, felt) {
  const slakk = felt.desimalar > 0 ? 0.5 * 10 ** -felt.desimalar : 0;
  return Math.abs(verdi - felt.verdi) <= slakk + 1e-9;
}

// Check typed values against a number answer {felt, feil}. `alt` is the alternative a wrong answer matches
// (its misconception is the feedback), else null. `tom` is true while a field is empty or not a number.
export function sjekkTal(tal, svar) {
  const verdiar = tal.felt.map((_, i) => lesTal(svar?.[i]));
  if (verdiar.some((v) => v === null)) return { tom: true, rett: false, alt: null, felt: verdiar.map(() => false) };
  const felt = verdiar.map((v, i) => likt(v, tal.felt[i]));
  const rett = felt.every(Boolean);
  const treff = rett ? null : tal.feil.find((f) => f.verdiar.every((v, i) => likt(verdiar[i], { ...tal.felt[i], verdi: v })));
  return { tom: false, rett, alt: treff ? treff.alt : null, felt };
}

// Splits task text into tokens; a formula ($…$) or code span (`…`) is one token, so marking never cuts through it.
const delOpp = (s) => String(s ?? "").match(/\$[^$]*\$|`[^`]*`|\s+|[^\s$`]+/g) ?? [];

// What is new in `no` compared with `forrige`, as segments [{t, ny}]. The pupil sees one task at a time,
// so the contrast is carried by marking the changed words. Nothing is marked when more than half the
// text differs: then the two tasks are not a minimal pair in their wording.
export function merkNytt(forrige, no) {
  const a = delOpp(forrige);
  const b = delOpp(no);
  // Longest common subsequence over tokens.
  const l = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) l[i][j] = a[i] === b[j] ? l[i + 1][j + 1] + 1 : Math.max(l[i + 1][j], l[i][j + 1]);
  const ny = new Array(b.length).fill(true);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) ny[j++] = (i++, false);
    else if (l[i + 1][j] >= l[i][j + 1]) i++;
    else j++;
  }
  const ord = b.map((t, j) => ({ t, rom: /^\s+$/.test(t), ny: ny[j] }));
  const tel = ord.filter((o) => !o.rom);
  if (!tel.length || tel.filter((o) => o.ny).length > tel.length / 2) return [{ t: String(no ?? ""), ny: false }];
  // Whitespace between two changed words belongs to the mark; other whitespace never does.
  ord.forEach((o, j) => {
    if (o.rom) o.ny = ord[j - 1]?.ny === true && ord[j + 1]?.ny === true;
  });
  const ut = [];
  for (const o of ord) {
    const sist = ut.at(-1);
    if (sist && sist.ny === o.ny) sist.t += o.t;
    else ut.push({ t: o.t, ny: o.ny });
  }
  return ut;
}

// "Try more" ends early: `n` tasks in a row right at the first attempt are enough.
// `forste` maps task id to whether the first answer was right. Returns true when the pupil may move on after task `i`.
export function nokPaaRad(ids, forste, i, n = 2) {
  if (i >= ids.length - 1) return true;
  let rad = 0;
  for (let k = 0; k <= i; k++) {
    rad = forste[ids[k]] === true ? rad + 1 : 0;
    if (rad >= n && k === i) return true;
  }
  return false;
}
