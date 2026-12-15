import { test } from "node:test";
import assert from "node:assert/strict";
import { lesKodar, analyse, stoppunkt } from "../site/klasse.js";
import { lagKode } from "../site/kode.js";

// A small chain: a -> b -> c, and d on its own. Ids are real so they have a place in the code.
const A = "2P/prosentvis-endring";
const B = "2P/vekstfaktor";
const C = "2P/fleire-endringar";
const D = "2P/prosentpoeng";
const bank = {
  nodar: { [A]: { namn: "a", pre: [] }, [B]: { namn: "b", pre: [A] }, [C]: { namn: "c", pre: [B] }, [D]: { namn: "d", pre: [] } },
  tema: [{ id: "t", namn: "Tema", nodar: [A, D, B, C] }, { id: "tomt", namn: "Tomt", nodar: [] }],
};
const st = (verdi, sikker) => ({ verdi, kjelde: verdi === "truleg" ? "utleidd" : "testa", ...(sikker ? { sikker } : {}) });
const kode = (status, dato) => lagKode(status, [], dato);

test("names come from the same line or the line above", () => {
  const k1 = kode({ [A]: st("heilt") });
  const k2 = kode({ [A]: st("ikkje") });
  const k3 = kode({ [B]: st("delvis") });
  const { elevar, feil } = lesKodar(`Kari Nordmann: ${k1}\n\nOla\n${k2}\n${k3}\nIkkje ein kode her\n`);
  assert.deepEqual(elevar.map((e) => e.namn), ["Kari Nordmann", "Ola", "Elev 1"]);
  assert.equal(elevar[1].status[A].verdi, "ikkje");
  assert.deepEqual(feil, []);
});

test("a damaged code is reported, not shown", () => {
  const k = kode({ [A]: st("heilt") });
  const { elevar, feil } = lesKodar(`Kari ${k.slice(0, -2)}xx\nOla ${k}`);
  assert.deepEqual(elevar.map((e) => e.namn), ["Ola"]);
  assert.equal(feil[0].namn, "Kari");
});

test("the newest code wins when a pupil is pasted twice", () => {
  const gammal = kode({ [A]: st("ikkje") }, new Date(2026, 10, 1));
  const ny = kode({ [A]: st("heilt") }, new Date(2026, 11, 1));
  const { elevar } = lesKodar(`Kari ${ny}\nKari ${gammal}`);
  assert.equal(elevar.length, 1);
  assert.equal(elevar[0].status[A].verdi, "heilt");
});

test("stop points skip nodes whose prerequisite already fails", () => {
  const s = stoppunkt(bank, { [A]: st("ikkje"), [B]: st("ikkje"), [D]: st("delvis") });
  assert.deepEqual(s.map((x) => x.node), [A, D]);
});

test("help first: an early gap outranks a late one, and inferred nodes never count", () => {
  const elevar = [
    { namn: "Sein", dato: "2026-12-01", trena: [], status: { [A]: st("heilt"), [B]: st("heilt"), [C]: st("ikkje") } },
    { namn: "Tidleg", dato: "2026-12-01", trena: [], status: { [A]: st("ikkje") } },
    { namn: "Trygg", dato: "2026-12-01", trena: [], status: { [C]: st("heilt"), [B]: st("truleg"), [A]: st("truleg") } },
    { namn: "Tom", dato: "2026-12-01", trena: [], status: {} },
  ];
  const a = analyse(bank, elevar);
  assert.deepEqual(a.hjelp.map((r) => r.namn), ["Tidleg", "Sein"]);
  assert.deepEqual(a.utanStopp, ["Trygg"]);
  assert.deepEqual(a.ikkjeKartlagt, ["Tom"]);
  // "truleg" is not measured: A was measured for two pupils only.
  const fa = a.felles.find((t) => t.node === A);
  assert.deepEqual({ fast: fa.fast, maalt: fa.maalt }, { fast: 1, maalt: 2 });
  assert.equal(a.tal, 4);
});

test("groups share the first stop point, and topics without results are left out", () => {
  const elevar = ["X", "Y", "Z"].map((namn, i) => ({ namn, dato: "2026-12-01", trena: i ? [] : [D], status: { [i === 2 ? D : B]: st("ikkje"), [A]: st("heilt") } }));
  const a = analyse(bank, elevar);
  assert.deepEqual(a.grupper, [{ node: B, elevar: ["X", "Y"] }, { node: D, elevar: ["Z"] }]);
  assert.deepEqual(a.tema.map((t) => t.id), ["t"]);
  assert.deepEqual(a.tema[0].rader[0].celler, ["heilt", "ukjend", "ikkje", "ukjend"]);
  assert.deepEqual(a.tema[0].rader[0].trena, [false, true, false, false]);
});
