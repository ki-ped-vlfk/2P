import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSession, next, answer, result, overlegg, scope } from "../site/engine.js";

const bank = JSON.parse(readFileSync(new URL("../site/data/kartleggar.json", import.meta.url)));
const rett = (q) => q.alternativ.findIndex((a) => a.rett);
const gale = (q) => q.alternativ.findIndex((a) => !a.rett);
const fixedRng = () => 0.5;

function ancestorsOf(node, set = new Set()) {
  for (const p of bank.nodar[node]?.pre ?? []) if (!set.has(p)) { set.add(p); ancestorsOf(p, set); }
  return set;
}
// True for the node itself and every node that builds on it.
const dependsOn = (q, node) => q.node === node || ancestorsOf(q.node).has(node);

function run(temaIds, policy) {
  const s = createSession(bank, temaIds, { rng: fixedRng });
  let cur;
  let guard = 0;
  while ((cur = next(s)) && guard++ < 200) {
    const [idx, sikker] = policy(cur.q, s);
    answer(s, idx, sikker);
  }
  return s;
}

test("all correct and sure: fewer questions than nodes, nothing failing, inferred nodes are only truleg", () => {
  const s = run(["prosent"], (q) => [rett(q), true]);
  const r = result(s);
  assert.ok(s.svar.length < scope(s, "prosent").length, `asked ${s.svar.length}`);
  assert.equal(r.tema[0].tal.ikkje, 0);
  assert.equal(r.tema[0].tal.ukjend, 0);
  assert.equal(r.stopp.length, 0);
  for (const st of Object.values(s.status)) assert.ok(st.kjelde === "testa" ? st.verdi === "heilt" : st.verdi === "truleg");
});

test("starts in the middle of the chain, not at the top or bottom", () => {
  for (const tema of ["prosent", "statistikk"]) {
    const s = createSession(bank, [tema], { rng: fixedRng });
    const first = next(s).q.node;
    const all = scope(s, tema).map((n) => ancestorsOf(n).size);
    const d = ancestorsOf(first).size;
    assert.ok(d > 0 && d < Math.max(...all), `${tema}: ${first} has ${d} ancestors`);
  }
});

test("inference stays inside the topic and skips recall questions", () => {
  const s = run(["prosent", "statistikk"], (q) => [rett(q), true]);
  // Nodes outside the chosen topics and their prerequisites are never touched.
  assert.equal(s.status["2P/ulikskap"], undefined);
  assert.equal(s.status["2P/andregradsulikskap"], undefined);
  const s13 = s.svar.find((x) => x.id === "s13");
  if (s13) assert.equal(s.status["2P/kvartilar"]?.kjelde ?? "testa", "testa");
});

test("a spot check asks one inferred node per topic", () => {
  const s = run(["statistikk"], (q) => [rett(q), true]);
  assert.ok(s.stikk.statistikk);
});

test("truleg is not exported", () => {
  const s = run(["prosent"], (q) => [rett(q), true]);
  const o = overlegg(s);
  for (const v of Object.values(o.merke)) assert.notEqual(v, "truleg");
  assert.ok(Object.values(s.status).some((x) => x.verdi === "truleg"));
});

test("a gap in vekstfaktor is found as the stop point, and nodes above it are not marked heilt", () => {
  const s = run(["prosent"], (q) => (dependsOn(q, "2P/vekstfaktor") ? [gale(q), true] : [rett(q), true]));
  const r = result(s);
  const noder = r.stopp.map((x) => x.node);
  assert.ok(noder.includes("2P/vekstfaktor"), JSON.stringify(r.stopp));
  assert.notEqual(s.status["2P/fleire-endringar"]?.verdi, "heilt");
  assert.ok(["heilt", "truleg"].includes(s.status["2P/brok-desimal-prosent"]?.verdi));
  const vf = r.stopp.find((x) => x.node === "2P/vekstfaktor");
  assert.ok(vf.misoppfatning);
});

test("one slip followed by a correct second question gives delvis", () => {
  const seen = new Set();
  const s = run(["statistikk"], (q) => {
    if (dependsOn(q, "2P/sentralmaal") && !seen.has(q.node)) {
      seen.add(q.node);
      return [gale(q), true];
    }
    return [rett(q), true];
  });
  assert.equal(s.status["2P/sentralmaal"].verdi, "delvis");
});

test("guessing gives delvis, and 'veit ikkje' gives ikkje", () => {
  const s = run(["statistikk"], (q) => (q.node === "2P/kvartilar" ? [null, false] : [rett(q), false]));
  assert.equal(s.status["2P/kvartilar"].verdi, "ikkje");
  assert.ok(Object.values(s.status).some((x) => x.verdi === "delvis"));
});

test("everything wrong ends without looping and reaches the bottom of the chain", () => {
  const s = run(["prosent", "statistikk"], (q) => [gale(q), true]);
  assert.ok(s.svar.length <= 2 * 14);
  assert.equal(s.status["2P/brok-desimal-prosent"].verdi, "ikkje");
  const r = result(s);
  assert.equal(r.stopp[0].node, "2P/brok-desimal-prosent");
});

test("overlay follows the eigenvurdering format", () => {
  const s = run(["prosent"], (q) => (q.node === "2P/prosentpoeng" ? [gale(q), true] : [rett(q), true]));
  const o = overlegg(s, new Date("2026-12-15T12:00:00Z"));
  assert.equal(o.format, "fagkart-overlegg/1");
  assert.equal(o.kart, "2P");
  assert.equal(o.type, "eigenvurdering");
  assert.equal(o.namn, "Mi eigenvurdering");
  assert.deepEqual(o.skala, ["ikkje", "delvis", "heilt"]);
  assert.match(o.oppdatert, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/);
  for (const [n, v] of Object.entries(o.merke)) {
    assert.ok(n.startsWith("2P/"));
    assert.ok(o.skala.includes(v));
  }
  assert.equal(o.merke["2P/prosentpoeng"], "ikkje");
});
