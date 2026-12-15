import test from "node:test";
import assert from "node:assert/strict";
import { oppsett, teiknKart, linjer } from "../site/kart.js";

// Same shape as the real map: four groups with 3, 2, 2 and 1 topics.
const storleik = [[9, 1], [10, 1], [6, 1], [8, 2], [10, 2], [15, 3], [5, 3], [10, 4]];
const tema = storleik.map(([n, g], i) => ({
  id: `t${i}`,
  namn: `Tema nummer ${i}`,
  g,
  nodar: Array.from({ length: n }, (_, k) => ({ namn: `Node ${k}`, status: k % 2 ? "heilt" : "ukjend", her: k === 0 })),
}));
const grupper = [1, 2, 3, 4].map((g) => ({ g, namn: `Gruppe ${g}` }));

for (const smal of [false, true]) {
  test(`every node gets its own dot (${smal ? "tall" : "wide"})`, () => {
    const { tema: ut, P } = oppsett(tema, smal);
    const alle = ut.flatMap((t) => t.punkt);
    assert.equal(alle.length, storleik.reduce((s, [n]) => s + n, 0));
    for (const t of ut) assert.equal(t.punkt.length, t.nodar.length);
    // No two dots overlap, across the whole map.
    for (let i = 0; i < alle.length; i++)
      for (let j = i + 1; j < alle.length; j++)
        assert.ok(Math.hypot(alle[i].x - alle[j].x, alle[i].y - alle[j].y) >= 2 * P.nr, `dots ${i} and ${j} overlap`);
  });

  test(`topics keep clear of each other and of the centre (${smal ? "tall" : "wide"})`, () => {
    const { tema: ut, nav } = oppsett(tema, smal);
    const alle = [nav, ...ut];
    for (let i = 0; i < alle.length; i++)
      for (let j = i + 1; j < alle.length; j++) {
        const a = alle[i];
        const b = alle[j];
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 1, `${a.id ?? "nav"} and ${b.id} overlap`);
      }
  });
}

test("the drawing links every topic and escapes names", () => {
  const svg = teiknKart({ tema: [{ ...tema[0], namn: "A < B & C" }, ...tema.slice(1)], grupper, smal: false });
  for (const t of tema) assert.ok(svg.includes(`href="#${t.id}"`));
  assert.ok(svg.includes("A &lt; B &amp; C") || svg.includes("A &lt; B"));
  assert.ok(!svg.includes("A < B"));
  assert.equal(svg.match(/class="pk /g).length, 73);
  assert.ok(!svg.includes("NaN"));
});

test("the map copes with more topics, and with a topic without nodes", () => {
  const mange = [...tema, { id: "ny", namn: "Nytt", g: 4, nodar: [] }, { id: "ny2", namn: "Nytt to", g: 2, nodar: tema[0].nodar }];
  const svg = teiknKart({ tema: mange, grupper, smal: true });
  assert.ok(svg.includes('href="#ny"'));
  assert.ok(!svg.includes("NaN"));
});

test("long names break into two lines near the middle", () => {
  assert.deepEqual(linjer("Ulikskapar"), ["Ulikskapar"]);
  assert.deepEqual(linjer("Lønn, indeksar og reallønn"), ["Lønn, indeksar", "og reallønn"]);
});
