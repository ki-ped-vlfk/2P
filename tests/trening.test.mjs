import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startsteg, stegFor, finnSteg, nodeForAspekt, faktaVurdering, nodeFerdig, forslag, synleg, ovingsmerke, del1sett, del1resultat, lesTal, sjekkTal, merkNytt, nokPaaRad } from "../site/trening.js";

const bank = JSON.parse(readFileSync(new URL("../site/data/trening.json", import.meta.url)));
const tema = bank.tema[0];

test("the mapping status decides where training starts", () => {
  assert.equal(startsteg("ikkje"), "kontrast");
  assert.equal(startsteg("ukjend"), "kontrast");
  assert.equal(startsteg(undefined), "kontrast");
  assert.equal(startsteg("delvis"), "generalisering");
  assert.equal(startsteg("truleg"), "fusjon");
  assert.equal(startsteg("heilt"), "fusjon");
});

test("a node gets contrast and generalization per aspect, then fusion", () => {
  const steg = stegFor(tema, "2P/vekstfaktor");
  assert.deepEqual(steg.map((s) => s.type), ["kontrast", "generalisering", "kontrast", "generalisering", "fusjon"]);
  assert.equal(finnSteg(steg, "fusjon"), 4);
  assert.equal(finnSteg(steg, "kontrast", "vf-opphavleg"), 2);
  assert.equal(finnSteg(steg, "finst-ikkje"), 0);
});

test("every core node of the topic has steps ending in fusion", () => {
  for (const n of tema.nodar) assert.equal(stegFor(tema, n).at(-1)?.type, "fusjon", n);
});

test("an aspect on a wrong answer leads to a node with a contrast pair for it", () => {
  const alle = [...tema.fusjon.flatMap((f) => f.alternativ), ...tema.store.flatMap((s) => s.svar.alternativ)];
  for (const a of alle.filter((x) => x.aspekt)) {
    const node = nodeForAspekt(tema, a.aspekt);
    assert.ok(node, a.aspekt);
    assert.ok(stegFor(tema, node).some((s) => s.type === "kontrast" && s.aspekt === a.aspekt), a.aspekt);
  }
});

test("facts are done when all facts and no noise are picked", () => {
  const tekst = [{ t: "a" }, { t: "b", rolle: "fakta" }, { t: "c", rolle: "stoy" }, { t: "d", rolle: "fakta" }, { t: "e", rolle: "sporsmal" }];
  assert.deepEqual(faktaVurdering(tekst, new Set()), { manglar: 2, stoy: 0, ferdig: false });
  assert.deepEqual(faktaVurdering(tekst, new Set([1, 2, 3])), { manglar: 0, stoy: 1, ferdig: false });
  assert.deepEqual(faktaVurdering(tekst, new Set([1, 3])), { manglar: 0, stoy: 0, ferdig: true });
});

test("the start page suggests at most three things, one of them a large task", () => {
  const f = forslag(bank, () => "ukjend", { fusjon: {}, stor: {} });
  assert.equal(f.length, 3);
  assert.deepEqual(f.map((x) => x.slag), ["node", "node", "stor"]);
  assert.deepEqual(f.slice(0, 2).map((x) => x.node), tema.nodar.slice(0, 2));
});

test("suggestions follow the mapping: practise before partly before the rest", () => {
  const status = (n) => ({ "2P/vekstfaktor": "delvis", "2P/eksponentiell-modell": "ikkje", "2P/prosentvis-endring": "heilt" })[n] ?? "ukjend";
  const f = forslag(bank, status, { fusjon: {}, stor: {} });
  assert.deepEqual(f.slice(0, 2).map((x) => x.node), ["2P/eksponentiell-modell", "2P/vekstfaktor"]);
});

test("the sub-skill in progress comes first, and finished ones are left out", () => {
  const fusjon = Object.fromEntries(tema.fusjon.filter((x) => x.node === tema.nodar[0]).map((x) => [x.id, true]));
  assert.equal(nodeFerdig(tema, tema.nodar[0], { fusjon }), true);
  const stor = Object.fromEntries(bank.tema.flatMap((t) => t.store).map((s) => [s.id, true]));
  const f = forslag(bank, () => "ukjend", { fusjon, stor, sist: "2P/prosentpoeng" });
  assert.equal(f.length, 3);
  assert.equal(f[0].node, "2P/prosentpoeng");
  assert.ok(f.every((x) => x.slag === "node" && x.node !== tema.nodar[0]));
});

test("practice after the mapping lifts what is shown, but never to 'heilt'", () => {
  assert.equal(synleg(undefined, undefined), "ukjend");
  assert.equal(synleg({ verdi: "ikkje", kjelde: "testa", tid: 10 }, undefined), "ikkje");
  assert.equal(synleg({ verdi: "ikkje", kjelde: "testa", tid: 10 }, { v: "paveg", tid: 20 }), "delvis");
  assert.equal(synleg({ verdi: "ikkje", kjelde: "testa", tid: 10 }, { v: "ovd", tid: 20 }), "ovd");
  assert.equal(synleg(undefined, { v: "ovd", tid: 20 }), "ovd");
  assert.equal(synleg({ verdi: "truleg", kjelde: "utleidd" }, { v: "paveg", tid: 20 }), "truleg");
  assert.equal(synleg({ verdi: "heilt", kjelde: "testa", tid: 10 }, { v: "ovd", tid: 20 }), "heilt");
});

test("a mapping that tested the node after the practice wins", () => {
  assert.equal(synleg({ verdi: "ikkje", kjelde: "testa", tid: 30 }, { v: "ovd", tid: 20 }), "ikkje");
  // Results stored before timestamps existed count as older than any practice.
  assert.equal(synleg({ verdi: "ikkje", kjelde: "testa" }, { v: "ovd", tid: 20 }), "ovd");
});

test("the practice mark goes from nothing to 'paveg' to 'ovd' and never back", () => {
  const node = "2P/vekstfaktor";
  const fus = tema.fusjon.filter((f) => f.node === node);
  const fg = { fusjon: {}, stor: {}, node: {} };
  assert.equal(ovingsmerke(tema, node, fg, false), null);
  assert.equal(ovingsmerke(tema, node, fg, true), "paveg");
  fg.node[node] = { v: "paveg", tid: 1 };
  fg.fusjon[fus[0].id] = true;
  assert.equal(ovingsmerke(tema, node, fg, false), fus.length === 1 ? "ovd" : "paveg");
  for (const f of fus) fg.fusjon[f.id] = true;
  assert.equal(ovingsmerke(tema, node, fg, false), "ovd");
});

// A small deterministic generator, so the picks are the same in every run.
function lcg(seed) {
  let x = seed;
  return () => (x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296;
}
const del1 = bank.tema.flatMap((t) => t.fusjon.filter((f) => f.del === 1).map((f) => ({ ...f, tema: t.id })));

test("a whole Del 1 has twelve Del 1 tasks from every topic, two from the heavy ones", () => {
  const ids = del1sett(bank, {}, 12, lcg(1));
  assert.equal(ids.length, 12);
  assert.equal(new Set(ids).size, 12);
  const perTema = {};
  for (const id of ids) {
    const q = del1.find((f) => f.id === id);
    assert.ok(q, `${id} is a Del 1 task`);
    perTema[q.tema] = (perTema[q.tema] ?? 0) + 1;
  }
  assert.equal(Object.keys(perTema).length, bank.tema.length);
  for (const t of ["prosent", "statistikk", "personleg-okonomi", "geometri"]) assert.equal(perTema[t], 2);
});

test("a short set holds the heavy topics and two of the others", () => {
  const ids = del1sett(bank, {}, 6, lcg(2));
  assert.equal(ids.length, 6);
  const tema = new Set(ids.map((id) => del1.find((f) => f.id === id).tema));
  assert.equal(tema.size, 6);
  for (const t of ["prosent", "statistikk", "personleg-okonomi", "geometri"]) assert.ok(tema.has(t));
});

test("a new set prefers tasks the pupil has not solved or met", () => {
  const datasett = del1.filter((f) => f.tema === "datasett").map((f) => f.id);
  const [ny, ...resten] = datasett;
  const framgang = { fusjon: { [resten[0]]: true }, del1: { sett: resten } };
  for (let seed = 1; seed < 20; seed++) assert.ok(del1sett(bank, framgang, 12, lcg(seed)).includes(ny));
});

test("the result counts per topic and lists wrong and open tasks", () => {
  const ids = del1sett(bank, {}, 12, lcg(3));
  const svar = {};
  ids.forEach((id, i) => {
    const q = del1.find((f) => f.id === id);
    const rett = q.alternativ.findIndex((a) => a.rett);
    if (i === 0) return; // left open
    svar[id] = i === 1 ? (rett + 1) % q.alternativ.length : rett;
  });
  const r = del1resultat(bank, ids, svar);
  assert.equal(r.total, 12);
  assert.equal(r.rette, 10);
  assert.deepEqual(r.feil.map((q) => q.id), [ids[0], ids[1]]);
  assert.equal(r.perTema.reduce((s, t) => s + t.total, 0), 12);
});

test("the build does not leave the correct alternative in a fixed position", () => {
  const plass = new Set(del1.map((q) => q.alternativ.findIndex((a) => a.rett)));
  assert.ok(plass.size > 1);
});

test("typed numbers accept comma, point and spaces", () => {
  assert.equal(lesTal("2,5"), 2.5);
  assert.equal(lesTal(" 36 300 "), 36300);
  assert.equal(lesTal("−3"), -3);
  assert.equal(lesTal("1.000,5"), null);
  assert.equal(lesTal("tolv"), null);
  assert.equal(lesTal(""), null);
});

test("a number answer is right at its precision, and a wrong one finds its misconception", () => {
  const tal = { felt: [{ verdi: 2.7, desimalar: 1 }], feil: [{ verdiar: [160], alt: 2 }] };
  assert.equal(sjekkTal(tal, ["2,7"]).rett, true);
  assert.equal(sjekkTal(tal, ["2,67"]).rett, true);
  assert.equal(sjekkTal(tal, ["2,8"]).rett, false);
  assert.equal(sjekkTal(tal, ["160"]).alt, 2);
  assert.equal(sjekkTal(tal, ["7"]).alt, null);
  assert.equal(sjekkTal(tal, [""]).tom, true);
  const heil = { felt: [{ verdi: 12, desimalar: 0 }], feil: [] };
  assert.equal(sjekkTal(heil, ["12,4"]).rett, false);
});

test("Del 1 tasks with numeric alternatives get a number answer that matches the key", () => {
  const med = bank.tema.flatMap((t) => t.fusjon).filter((f) => f.tal);
  assert.ok(med.length > 30);
  for (const q of med) {
    assert.equal(q.del, 1);
    const feil = q.tal.feil.map((f) => q.alternativ[f.alt]);
    assert.ok(feil.every((a) => a && !a.rett), q.id);
    if (q.tal.felt.length === 1) assert.equal(feil.length, q.alternativ.length - 1, q.id);
    else assert.ok(feil.length <= q.alternativ.length - 1, q.id);
    for (const f of q.tal.feil) assert.equal(f.verdiar.length, q.tal.felt.length, q.id);
  }
});

test("what changed between two tasks is marked, with formulas kept whole", () => {
  const a = "Ei jakke kostar $1200$ kr og blir sett ned til $900$ kr. Kor mange prosent er prisen sett ned?";
  const b = "Ei jakke kostar $900$ kr og blir sett opp til $1200$ kr. Kor mange prosent er prisen sett opp?";
  const d = merkNytt(a, b);
  assert.equal(d.map((x) => x.t).join(""), b);
  assert.deepEqual(d.filter((x) => x.ny).map((x) => x.t), ["$900$", "opp", "$1200$", "opp?"]);
  const f = merkNytt("Modellen $f(x) = 6000 \\cdot 1{,}08^x$ viser besøk.", "Modellen $f(x) = 6000 \\cdot 0{,}92^x$ viser besøk.");
  assert.deepEqual(f.filter((x) => x.ny).map((x) => x.t), ["$f(x) = 6000 \\cdot 0{,}92^x$"]);
});

test("nothing is marked when the tasks are equal or mostly different", () => {
  assert.deepEqual(merkNytt("Same tekst her.", "Same tekst her."), [{ t: "Same tekst her.", ny: false }]);
  assert.deepEqual(merkNytt("Ein bil kostar mykje.", "Kor høg er trekanten?"), [{ t: "Kor høg er trekanten?", ny: false }]);
});

test("every contrast pair in the bank survives marking with its text intact", () => {
  for (const t of bank.tema)
    for (const s of t.sett) {
      const [a, b] = s.kontrast.par;
      assert.equal(merkNytt(a.stamme, b.stamme).map((x) => x.t).join(""), b.stamme, b.id);
    }
});

test("two right in a row at the first attempt end the set early", () => {
  const ids = ["a", "b", "c", "d"];
  assert.equal(nokPaaRad(ids, { a: true }, 0), false);
  assert.equal(nokPaaRad(ids, { a: true, b: true }, 1), true);
  assert.equal(nokPaaRad(ids, { a: false, b: true }, 1), false);
  assert.equal(nokPaaRad(ids, { a: false, b: true, c: true }, 2), true);
  assert.equal(nokPaaRad(ids, { a: true, b: false, c: true }, 2), false);
  assert.equal(nokPaaRad(ids, { a: true, b: false, c: true, d: false }, 3), true);
});
