import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { figurSvg, FIGURTYPAR } from "../site/figur.js";

test("every figure type draws an svg with its labels and alt text", () => {
  for (const [type, felt] of Object.entries(FIGURTYPAR)) {
    const maal = Object.fromEntries(felt.map((f, i) => [f, `m${i}`]));
    const svg = figurSvg({ type, alt: "Ein figur med mål.", maal });
    assert.match(svg, /^<svg class="figur" viewBox="0 0 320 200" role="img" aria-label="Ein figur med mål\.">/, type);
    for (const m of Object.values(maal)) assert.ok(svg.includes(`>${m}</text>`), `${type}: ${m}`);
    assert.ok(!svg.includes("NaN") && !svg.includes("undefined"), type);
  }
});

test("a figure without labels still draws, and unknown or missing figures give nothing", () => {
  assert.match(figurSvg({ type: "sirkel", alt: "Ein sirkel utan mål." }), /<circle/);
  assert.equal(figurSvg(undefined), "");
  assert.equal(figurSvg({ type: "finst-ikkje", alt: "x" }), "");
});

test("the dividing line of an L-shape is drawn only when asked for", () => {
  const utan = figurSvg({ type: "lform", alt: "L-form." });
  const med = figurSvg({ type: "lform", alt: "L-form.", delelinje: true });
  assert.ok(!utan.includes("f-hjelp"));
  assert.ok(med.includes('class="f-hjelp"'));
});

test("labels and alt text are escaped", () => {
  const svg = figurSvg({ type: "rektangel", alt: 'a "b" <c>', maal: { breidd: "<5" } });
  assert.ok(svg.includes('aria-label="a &quot;b&quot; &lt;c&gt;"'));
  assert.ok(svg.includes(">&lt;5</text>"));
});

test("the page and the build script agree on figure types and labels", () => {
  const py = readFileSync(new URL("../scripts/figur.py", import.meta.url), "utf8");
  for (const [type, felt] of Object.entries(FIGURTYPAR)) {
    const linje = `"${type}": [${felt.map((f) => `"${f}"`).join(", ")}],`;
    assert.ok(py.includes(linje), linje);
  }
});

test("data figures draw to scale, with the curves, bars and the cut axis visible", () => {
  const graf = figurSvg({ type: "graf", alt: "Graf.", x: [-2, 6, 1], y: [-4, 10, 2], kurver: [{ namn: "f", linje: [2, 1] }, { namn: "g", parabel: [1, -2, -3] }], punkt: [[1, 3, "A"]] });
  assert.match(graf, /viewBox="0 0 320 240"/);
  assert.equal((graf.match(/class="f-kurve"/g) ?? []).length, 2);
  assert.ok(graf.includes(">f</text>") && graf.includes(">A</text>") && graf.includes("−4"));
  assert.ok(!graf.includes("NaN"));
  const soyle = figurSvg({ type: "soyle", alt: "Søyle.", kategoriar: ["2022", "2023"], verdiar: [8, 10], y: [7, 10, 1] });
  assert.equal((soyle.match(/class="f-soyle f-s1"/g) ?? []).length, 2);
  assert.ok(soyle.includes("M41,201"), "break mark on an axis that does not start at zero");
  const hist = figurSvg({ type: "histogram", alt: "Histogram.", klasser: [[0, 10], [10, 30]], hogder: [1, 2], y: [0, 3, 1] });
  assert.equal((hist.match(/<rect/g) ?? []).length, 2);
  assert.ok(!hist.includes("NaN"));
  const boks = figurSvg({ type: "boksplott", alt: "Boksplott.", x: [0, 20, 2], plott: [{ namn: "A", fem: [2, 5, 8, 12, 18] }, { namn: "B", fem: [4, 6, 7, 9, 14] }] });
  assert.equal((boks.match(/<rect/g) ?? []).length, 2);
  assert.ok(boks.includes(">A</text>") && !boks.includes("NaN"));
});

test("numbers on the axes use decimal comma and a minus sign", async () => {
  const { talTekst } = await import("../site/figur.js");
  assert.equal(talTekst(0.5), "0,5");
  assert.equal(talTekst(-3), "−3");
  assert.equal(talTekst(25000), "25 000");
  assert.equal(talTekst(1000), "1000");
});
