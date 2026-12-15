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

test("all correct and sure: few questions, everything in scope is heilt", () => {
  const s = run(["prosent"], (q) => [rett(q), true]);
  const r = result(s);
  assert.ok(s.svar.length < scope(s, "prosent").length, `asked ${s.svar.length}`);
  assert.equal(r.tema[0].tal.ikkje, 0);
  assert.equal(r.tema[0].tal.ukjend, 0);
  assert.equal(r.stopp.length, 0);
});

test("starts high in the chain", () => {
  const s = createSession(bank, ["prosent"], { rng: fixedRng });
  const first = next(s).q.node;
  assert.notEqual(first, "2P/brok-desimal-prosent");
  assert.ok(bank.nodar[first].pre.length > 0);
});

test("a gap in vekstfaktor is found as the stop point, and nodes above it are not marked heilt", () => {
  const s = run(["prosent"], (q) => (dependsOn(q, "2P/vekstfaktor") ? [gale(q), true] : [rett(q), true]));
  const r = result(s);
  const noder = r.stopp.map((x) => x.node);
  assert.ok(noder.includes("2P/vekstfaktor"), JSON.stringify(r.stopp));
  assert.notEqual(s.status["2P/fleire-endringar"]?.verdi, "heilt");
  assert.equal(s.status["2P/brok-desimal-prosent"]?.verdi, "heilt");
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
