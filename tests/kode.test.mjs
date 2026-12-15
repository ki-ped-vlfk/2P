import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { lagKode, lesKode, KODEMONSTER } from "../site/kode.js";
import { KODEINDEKS } from "../site/kodeindeks.js";

const kart = JSON.parse(readFileSync(new URL("../data/2P.json", import.meta.url)));
const bank = JSON.parse(readFileSync(new URL("../site/data/kartleggar.json", import.meta.url)));

test("every node in the map and the bank has a fixed place in the code", () => {
  const ids = new Set(KODEINDEKS);
  assert.equal(ids.size, KODEINDEKS.length, "no duplicates");
  const manglar = [...kart.nodar.filter((n) => n.type !== "kompetansemaal").map((n) => n.id), ...Object.keys(bank.nodar)].filter((id) => !ids.has(id));
  assert.deepEqual(manglar, [], "append new nodes at the end of site/kodeindeks.js");
});

test("the first places never move", () => {
  // Codes already shared depend on this order. Extend the list, never change it.
  const fyrste = createHash("sha256").update(KODEINDEKS.slice(0, 104).join("\n")).digest("hex").slice(0, 16);
  assert.equal(fyrste, "b2ff1abc0f96a4aa", "site/kodeindeks.js is append only");
});

test("a code round-trips status, trainer progress and date", () => {
  const status = {
    "2P/vekstfaktor": { verdi: "ikkje", kjelde: "testa", sikker: true, misoppfatning: "blir ikkje med" },
    "2P/prosentpoeng": { verdi: "ikkje", kjelde: "testa", sikker: false },
    "2P/prosentvis-endring": { verdi: "truleg", kjelde: "utleidd" },
    "2P/fleire-endringar": { verdi: "delvis", kjelde: "testa" },
    [KODEINDEKS.at(-1)]: { verdi: "heilt", kjelde: "testa" },
  };
  const kode = lagKode(status, ["2P/fleire-endringar"], new Date(2026, 11, 15));
  const ut = lesKode(kode);
  assert.equal(ut.dato, "2026-12-15");
  assert.deepEqual(ut.trena, ["2P/fleire-endringar"]);
  assert.deepEqual(ut.status["2P/vekstfaktor"], { verdi: "ikkje", kjelde: "testa", sikker: true });
  assert.equal(ut.status["2P/prosentpoeng"].sikker, false);
  assert.deepEqual(ut.status["2P/prosentvis-endring"], { verdi: "truleg", kjelde: "utleidd" });
  assert.equal(ut.status[KODEINDEKS.at(-1)].verdi, "heilt");
  assert.equal(Object.keys(ut.status).length, 5);
});

test("every length round-trips, and the code stays short", () => {
  for (let n = 0; n <= KODEINDEKS.length; n++) {
    const status = Object.fromEntries(KODEINDEKS.slice(0, n).map((id) => [id, { verdi: "heilt", kjelde: "testa" }]));
    const kode = lagKode(status);
    assert.equal(Object.keys(lesKode(kode).status).length, n);
    assert.ok(kode.length <= 85);
    assert.deepEqual(kode.match(KODEMONSTER), [kode]);
  }
});

test("unknown nodes and unknown values are left out", () => {
  const ut = lesKode(lagKode({ "2P/finst-ikkje": { verdi: "heilt", kjelde: "testa" }, "2P/vekstfaktor": { verdi: "rart" } }));
  assert.deepEqual(ut.status, {});
});

test("a damaged code is rejected", () => {
  const kode = lagKode({ "2P/vekstfaktor": { verdi: "heilt", kjelde: "testa" } });
  assert.throws(() => lesKode(kode.slice(0, -3)));
  const i = 8;
  const bytt = kode.slice(0, i) + (kode[i] === "B" ? "C" : "B") + kode.slice(i + 1);
  assert.throws(() => lesKode(bytt));
  assert.throws(() => lesKode("2P.1.!!!!"));
  assert.throws(() => lesKode("hei"));
});
