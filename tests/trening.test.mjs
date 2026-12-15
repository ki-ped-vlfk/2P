import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startsteg, stegFor, finnSteg, nodeForAspekt, faktaVurdering, nodeFerdig, forslag } from "../site/trening.js";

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
