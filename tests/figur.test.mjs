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
