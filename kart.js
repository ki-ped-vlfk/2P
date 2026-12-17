// The home map: 2P in the middle, a branch to each topic, one dot per thing to know around
// the topic, and a dashed outline around each topic group. Pure functions that return an
// SVG string, so the layout can be tested without a browser.

const TEIKN = { heilt: "✓", ovd: "✓", truleg: "✓", delvis: "~", ikkje: "", ukjend: "" };
const MAAL = {
  brei: { tr: 30, nr: 8.5, r0: 58, dr: 24, fs: 14.5, nav: 44, grein: 6 },
  smal: { tr: 25, nr: 7, r0: 47, dr: 18, fs: 15, nav: 36, grein: 5 },
};
// Starting places for up to eight topics, clockwise so each group stays together.
const STAD = {
  brei: [205, 248, 162, 292, 337, 28, 80, 118].map((v) => [330 * Math.cos((v * Math.PI) / 180), 245 * Math.sin((v * Math.PI) / 180)]),
  smal: [[-118, -190], [-112, -420], [-124, 70], [112, -430], [122, -200], [118, 130], [112, 410], [-116, 330]],
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const f = (n) => n.toFixed(1);
// Signed difference between two angles, in (-π, π].
const vd = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Small seeded generator, so the outlines are uneven but the same on every draw.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hull(p) {
  p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  const up = [];
  for (const q of p) {
    while (lo.length > 1 && cr(lo.at(-2), lo.at(-1), q) <= 0) lo.pop();
    lo.push(q);
  }
  for (const q of p.reverse()) {
    while (up.length > 1 && cr(up.at(-2), up.at(-1), q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// A soft, slightly uneven closed outline around a set of circles.
function omriss(sirklar, pad, r, ujamn = 6, steg = 46) {
  const pts = [];
  for (const c of sirklar)
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * 2 * Math.PI;
      pts.push([c.x + (c.r + pad) * Math.cos(a), c.y + (c.r + pad) * Math.sin(a)]);
    }
  const h = hull(pts);
  let lengd = 0;
  const seg = h.map((p, i) => {
    const q = h[(i + 1) % h.length];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    lengd += d;
    return d;
  });
  // Resample the hull at even steps, so the curve is equally round everywhere.
  const n = Math.max(8, Math.round(lengd / steg));
  const q = [];
  let i = 0;
  let gaatt = 0;
  for (let k = 0; k < n; k++) {
    let mal = (k / n) * lengd - gaatt;
    while (mal > seg[i]) {
      mal -= seg[i];
      gaatt += seg[i];
      i++;
    }
    const a = h[i];
    const b = h[(i + 1) % h.length];
    const u = mal / seg[i];
    q.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  const cx = q.reduce((s, p) => s + p[0], 0) / n;
  const cy = q.reduce((s, p) => s + p[1], 0) / n;
  for (const p of q) {
    const d = Math.hypot(p[0] - cx, p[1] - cy) || 1;
    const w = (r() - 0.5) * 2 * ujamn;
    p[0] += ((p[0] - cx) / d) * w;
    p[1] += ((p[1] - cy) / d) * w;
  }
  // Closed Catmull-Rom spline through the points, written as cubic Béziers.
  let d = `M${f(q[0][0])} ${f(q[0][1])}`;
  for (let k = 0; k < n; k++) {
    const p0 = q[(k - 1 + n) % n];
    const p1 = q[k];
    const p2 = q[(k + 1) % n];
    const p3 = q[(k + 2) % n];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return { d: d + "Z", pts: q };
}

// Push overlapping circles apart. Each one is also pulled gently back to where it started.
function spreier(ting, inne, ute, drag = 0.03) {
  for (const t of ting) {
    t.ax = t.x;
    t.ay = t.y;
  }
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i < ting.length; i++)
      for (let j = i + 1; j < ting.length; j++) {
        const a = ting[i];
        const b = ting[j];
        const min = a.r + b.r + (a.g === b.g ? inne : ute);
        const x = b.x - a.x;
        const y = b.y - a.y;
        const d = Math.hypot(x, y) || 0.01;
        if (d >= min) continue;
        const s = (min - d) / d / (a.fast || b.fast ? 1 : 2);
        if (!a.fast) {
          a.x -= x * s;
          a.y -= y * s;
        }
        if (!b.fast) {
          b.x += x * s;
          b.y += y * s;
        }
      }
    for (const t of ting)
      if (!t.fast) {
        t.x += (t.ax - t.x) * drag;
        t.y += (t.ay - t.y) * drag;
      }
  }
}

// Places for n dots around a topic: rings outside its circle, filled from the direction
// `mot` and outwards, skipping the wedges in `unnga` (the branch and the label).
function vifte(t, n, unnga, mot, P) {
  const plassar = [];
  for (let k = 0; plassar.length < n * 2 && k < 8; k++) {
    const rad = P.r0 + k * P.dr;
    const steg = (2 * P.nr + 9) / rad;
    for (let m = 0; m * steg <= Math.PI; m++)
      for (const sg of m ? [1, -1] : [1]) {
        const a = mot + sg * (m + (k % 2) / 2) * steg;
        if (Math.abs(vd(a, mot)) > Math.PI - steg / 2) continue;
        if (unnga.some((u) => Math.abs(vd(a, u.a)) < u.w)) continue;
        plassar.push({ k, a, d: Math.abs(vd(a, mot)), x: t.x + rad * Math.cos(a), y: t.y + rad * Math.sin(a) });
      }
  }
  plassar.sort((p, q) => p.k - q.k || p.d - q.d);
  // Around the topic in order, so neighbours in the list are neighbours on the map.
  const valde = plassar.slice(0, n).sort((p, q) => vd(p.a, mot) - vd(q.a, mot) || p.k - q.k);
  return { punkt: valde, r: Math.max(P.r0, ...valde.map((p) => P.r0 + p.k * P.dr)) + P.nr };
}

// Break a topic name into two lines near the middle.
export function linjer(namn) {
  if (namn.length < 13 || !namn.includes(" ")) return [namn];
  let best = -1;
  for (let i = 0; i < namn.length; i++)
    if (namn[i] === " " && (best < 0 || Math.abs(i - namn.length / 2) < Math.abs(best - namn.length / 2))) best = i;
  return [namn.slice(0, best), namn.slice(best + 1)];
}

/**
 * Work out where everything goes.
 * tema: [{ id, namn, g (group number from 1), nodar: [...] }], in map order.
 * Returns { P, nav, tema: [{ ..., x, y, r, opp, punkt: [{x, y}] }] }.
 */
export function oppsett(tema, smal) {
  const P = smal ? MAAL.smal : MAAL.brei;
  const stad = smal ? STAD.smal : STAD.brei;
  const nav = { x: 0, y: 0, r: P.nav, g: 0, fast: true };
  const ut = tema.map((t, i) => {
    // More topics than prepared places: continue on a wider ring.
    const [x, y] = stad[i] ?? [420 * Math.cos(i * 2.4), 420 * Math.sin(i * 2.4)];
    return { ...t, x, y, l: linjer(t.namn) };
  });
  const legg = () => {
    for (const t of ut) {
      const inn = Math.atan2(nav.y - t.y, nav.x - t.x);
      // The name goes under the circle, or over it when the branch comes in from below.
      t.opp = Math.abs(vd(inn, Math.PI / 2)) < 0.95;
      const v = vifte(t, t.nodar.length, [{ a: inn, w: 0.62 }, { a: t.opp ? -Math.PI / 2 : Math.PI / 2, w: 1.08 }], inn + Math.PI, P);
      t.punkt = v.punkt;
      t.r = Math.max(v.r, P.tr + 3 * P.fs);
    }
  };
  legg();
  spreier([nav, ...ut], 2, 34);
  legg();
  return { P, nav, tema: ut };
}

/**
 * Draw the map.
 * tema: [{ id, namn, g, etikett (accessible label), nodar: [{ namn, status, her }] }]
 * grupper: [{ g, namn }]. ikon: { [tema.id]: svg markup for a 48×48 box }.
 */
export function teiknKart({ tema, grupper, ikon = {}, smal = false, namn = "2P" }) {
  const { P, nav, tema: plassert } = oppsett(tema, smal);
  const r = rng(7);
  const bak = [];
  const framme = [];
  const boks = [{ x: nav.x, y: nav.y, r: nav.r, h: nav.r }];

  for (const gr of grupper) {
    const mine = plassert.filter((t) => t.g === gr.g);
    if (!mine.length) continue;
    const o = omriss(mine, 12, r);
    bak.push(`<path class="omr g-${gr.g}" d="${o.d}"/>`);
    for (const q of o.pts) boks.push({ x: q[0], y: q[1], r: 4, h: 4 });
    // The group name sits just outside the outline, on the edge that faces away from the centre.
    const my = o.pts.reduce((s, p) => s + p[1], 0) / o.pts.length;
    const opp = my < nav.y;
    const p = o.pts.reduce((b, q) => ((opp ? q[1] < b[1] : q[1] > b[1]) ? q : b));
    const w = gr.namn.length * 7.3 + 20;
    const y = p[1] + (opp ? -13 : 13);
    framme.push(`<g class="gruppenamn g-${gr.g}"><rect x="${f(p[0] - w / 2)}" y="${f(y - 11)}" width="${f(w)}" height="22" rx="11"/><text x="${f(p[0])}" y="${f(y + 4.5)}">${esc(gr.namn)}</text></g>`);
    boks.push({ x: p[0], y, r: w / 2, h: 12 });
  }

  const greiner = plassert.map((t, i) => {
    const boge = i % 2 ? 0.12 : -0.12;
    const mx = (nav.x + t.x) / 2 - (t.y - nav.y) * boge;
    const my = (nav.y + t.y) / 2 + (t.x - nav.x) * boge;
    return `<path class="grein g-${t.g}" stroke-width="${P.grein}" d="M${f(nav.x)} ${f(nav.y)}Q${f(mx)} ${f(my)} ${f(t.x)} ${f(t.y)}"/>`;
  });

  const lh = P.fs * 1.18;
  const sk = (P.tr * 1.25) / 48;
  const temaSvg = plassert.map((t) => {
    const kvister = t.punkt.map((p) => `<line class="kvist" x1="${f(t.x)}" y1="${f(t.y)}" x2="${f(p.x)}" y2="${f(p.y)}"/>`).join("");
    const prikkar = t.punkt
      .map((p, i) => {
        const n = t.nodar[i];
        const teikn = TEIKN[n.status] ?? "";
        return (
          `<circle class="pk pk-${n.status}${n.her ? " her" : ""}" cx="${f(p.x)}" cy="${f(p.y)}" r="${P.nr}"><title>${esc(n.namn)}</title></circle>` +
          (teikn ? `<text class="pt" x="${f(p.x)}" y="${f(p.y + P.nr * 0.42)}">${teikn}</text>` : "")
        );
      })
      .join("");
    const tekst = t.l
      .map((lin, i) => {
        const y = t.opp ? t.y - P.tr - 9 - (t.l.length - 1 - i) * lh : t.y + P.tr + P.fs + 3 + i * lh;
        return `<text class="namn" x="${f(t.x)}" y="${f(y)}">${esc(lin)}</text>`;
      })
      .join("");
    return `<a class="tema g-${t.g}" href="#${esc(t.id)}" aria-label="${esc(t.etikett ?? t.namn)}">
      <circle class="treff" cx="${f(t.x)}" cy="${f(t.y)}" r="${f(t.r)}"/>${kvister}${prikkar}
      <circle class="rund" cx="${f(t.x)}" cy="${f(t.y)}" r="${P.tr}"/>
      <g class="ik" transform="translate(${f(t.x - 24 * sk)} ${f(t.y - 24 * sk)}) scale(${sk.toFixed(3)})">${ikon[t.id] ?? ""}</g>${tekst}</a>`;
  });

  const midt = `<g class="nav" aria-hidden="true"><circle cx="${f(nav.x)}" cy="${f(nav.y)}" r="${nav.r}"/><text x="${f(nav.x)}" y="${f(nav.y + 10)}">${esc(namn)}</text></g>`;

  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const b of boks) {
    x0 = Math.min(x0, b.x - b.r);
    x1 = Math.max(x1, b.x + b.r);
    y0 = Math.min(y0, b.y - b.h);
    y1 = Math.max(y1, b.y + b.h);
  }
  const m = 10;
  return `<svg class="kart${smal ? " smal" : ""}" viewBox="${f(x0 - m)} ${f(y0 - m)} ${f(x1 - x0 + 2 * m)} ${f(y1 - y0 + 2 * m)}" style="--fs:${P.fs}px;--ps:${P.nr * 1.25}px" role="group" aria-label="Kart over ${esc(namn)}">${bak.join("")}${greiner.join("")}${temaSvg.join("")}${midt}${framme.join("")}</svg>`;
}
