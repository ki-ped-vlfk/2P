import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REG, KORT, IDE, TUR } from "../site/omgrepskart-oppsett.js";

const kart = JSON.parse(readFileSync(new URL("../data/2P.json", import.meta.url), "utf8"));
const nodar = kart.nodar.filter((n) => n.type !== "kompetansemaal");
const klynge = Object.fromEntries(nodar.map((n) => [n.id.split("/")[1], n.klynge]));
const plassert = Object.entries(REG).flatMap(([k, g]) => g.rows.flatMap(([, ids]) => ids.map((id) => [id, k])));

test("every node in the map is placed exactly once", () => {
  const tal = {};
  for (const [id] of plassert) tal[id] = (tal[id] ?? 0) + 1;
  assert.deepEqual(Object.keys(klynge).filter((id) => tal[id] !== 1), []);
  assert.deepEqual(Object.keys(tal).filter((id) => !klynge[id]), []);
});

test("each node is placed in the region of its cluster", () => {
  assert.deepEqual(plassert.filter(([id, k]) => klynge[id] !== k), []);
  assert.deepEqual(Object.keys(REG).sort(), kart.klyngjer.map((k) => k.id).sort());
});

test("short labels, ideas and journeys only name nodes in the map", () => {
  const ukjende = [
    ...Object.keys(KORT),
    ...IDE.flatMap((q) => Object.keys(q[2])),
    ...TUR.flatMap((q) => q[2].map((s) => s[0])),
  ].filter((id) => !klynge[id]);
  assert.deepEqual(ukjende, []);
});
