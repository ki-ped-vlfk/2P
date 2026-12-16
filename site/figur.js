// Draws the optional `figur` field of a task as an SVG string. Pure (no DOM), so it runs in node --test.
// Figures are sketches, not to scale: the labels carry the measures. Colours come from the theme (style.css).

const B = 320; // viewBox width
const H = 200; // viewBox height

// Keep in step with FIGURTYPAR in scripts/figur.py.
export const FIGURTYPAR = {
  trekant: ["grunnlinje", "hogd", "venstre", "hogre"],
  rettvinkla: ["vassrett", "loddrett", "hypotenus"],
  rektangel: ["breidd", "hogd"],
  lform: ["botn", "venstre", "topp", "hogre", "innhakk_breidd", "innhakk_hogd"],
  sirkel: ["radius", "diameter"],
  formlike: ["liten_grunnlinje", "liten_venstre", "liten_hogre", "stor_grunnlinje", "stor_venstre", "stor_hogre"],
  prisme: ["lengd", "breidd", "hogd"],
  sylinder: ["radius", "diameter", "hogd"],
  kjegle: ["radius", "hogd", "sidekant"],
  kule: ["radius", "diameter"],
  pyramide: ["grunnside", "hogd", "sidekant"],
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const r1 = (n) => Math.round(n * 10) / 10;
const pkt = (p) => p.map(([x, y]) => `${r1(x)},${r1(y)}`).join(" ");
const flate = (p) => `<polygon class="f-flate" points="${pkt(p)}"/>`;
const linje = (a, b, kl = "f-hjelp") => `<line class="${kl}" x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}"/>`;
const merke = (t, x, y, anker = "middle") => (t ? `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${anker}">${esc(t)}</text>` : "");
// Small square that marks a right angle at p, opening towards (dx, dy).
const rettVinkel = ([x, y], dx, dy, s = 9) => `<polyline class="f-strek" points="${pkt([[x + dx * s, y], [x + dx * s, y + dy * s], [x, y + dy * s]])}"/>`;

// Label beside the segment a-b, pushed away from the point `bort` (usually the centre of the shape).
function sidemerke(t, a, b, bort, avstand = 13) {
  if (!t) return "";
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let n = [-(b[1] - a[1]), b[0] - a[0]];
  const len = Math.hypot(n[0], n[1]) || 1;
  n = [n[0] / len, n[1] / len];
  if ((m[0] - bort[0]) * n[0] + (m[1] - bort[1]) * n[1] < 0) n = [-n[0], -n[1]];
  const anker = n[0] > 0.35 ? "start" : n[0] < -0.35 ? "end" : "middle";
  return merke(t, m[0] + n[0] * avstand, m[1] + n[1] * avstand + 4.5, anker);
}

// Width and height that fit the box and follow `forhold` (clamped, so a sketch never gets extreme).
function passInn(forhold, maksB, maksH) {
  let [b, h] = Array.isArray(forhold) && forhold.length === 2 ? forhold.map(Number) : [3, 2];
  if (!(b > 0 && h > 0)) [b, h] = [3, 2];
  const f = Math.min(3, Math.max(1 / 3, b / h));
  const k = Math.min(maksB / f, maksH);
  return [k * f, k];
}

function trekantPunkt(x0, y0, b, h, topp) {
  return [[x0, y0], [x0 + b, y0], [x0 + b * topp, y0 - h]];
}

const TEIKN = {
  trekant({ maal: m, topp = 0.35 }) {
    const [A, Bp, C] = trekantPunkt(70, 165, 180, 125, topp);
    const midt = [(A[0] + Bp[0] + C[0]) / 3, (A[1] + Bp[1] + C[1]) / 3];
    let hogd = "";
    if (m.hogd) {
      const fot = [C[0], A[1]];
      hogd = linje(C, fot) + rettVinkel(fot, topp < 0.5 ? 1 : -1, -1) + merke(m.hogd, C[0] + (topp < 0.5 ? 7 : -7), (C[1] + A[1]) / 2 + 4, topp < 0.5 ? "start" : "end");
    }
    return flate([A, Bp, C]) + hogd + merke(m.grunnlinje, (A[0] + Bp[0]) / 2, A[1] + 20) + sidemerke(m.venstre, A, C, midt) + sidemerke(m.hogre, Bp, C, midt);
  },
  rettvinkla({ maal: m, forhold }) {
    const [b, h] = passInn(forhold, 190, 130);
    const A = [(B - b) / 2, 165];
    const Bp = [A[0] + b, 165];
    const C = [A[0], 165 - h];
    const midt = [A[0] + b / 3, 165 - h / 3];
    return flate([A, Bp, C]) + rettVinkel(A, 1, -1) + merke(m.vassrett, (A[0] + Bp[0]) / 2, A[1] + 20) + sidemerke(m.loddrett, A, C, midt) + sidemerke(m.hypotenus, Bp, C, midt);
  },
  rektangel({ maal: m, forhold }) {
    const [b, h] = passInn(forhold, 190, 125);
    const x = (B - b) / 2;
    const y = 165 - h;
    return `<rect class="f-flate" x="${r1(x)}" y="${r1(y)}" width="${r1(b)}" height="${r1(h)}"/>` + merke(m.breidd, B / 2, 185) + merke(m.hogd, x - 9, y + h / 2 + 4.5, "end");
  },
  lform({ maal: m, delelinje }) {
    // Bottom-left corner first, then anticlockwise: full bottom, short right side, step in, step up, top, full left side.
    const p = [[75, 165], [245, 165], [245, 100], [165, 100], [165, 40], [75, 40]];
    const midt = [140, 120];
    // The dashed line splits the L into two rectangles (left tall, right low).
    return flate(p) + (delelinje ? linje(p[3], [p[3][0], p[0][1]]) : "") + merke(m.botn, 160, 185) + sidemerke(m.hogre, p[1], p[2], midt) + merke(m.innhakk_breidd, 212, 92) +
      merke(m.innhakk_hogd, 174, 62, "start") + merke(m.topp, 120, 32) + sidemerke(m.venstre, p[5], p[0], midt);
  },
  sirkel({ maal: m }) {
    const [cx, cy, r] = [B / 2, 102, 78];
    let ut = `<circle class="f-flate" cx="${cx}" cy="${cy}" r="${r}"/><circle class="f-punkt" cx="${cx}" cy="${cy}" r="2.5"/>`;
    if (m.diameter) ut += linje([cx - r, cy], [cx + r, cy], "f-strek") + merke(m.diameter, cx, cy + 18);
    if (m.radius) {
      const ende = [cx + r * Math.cos(-0.6), cy + r * Math.sin(-0.6)];
      ut += linje([cx, cy], ende, "f-strek") + merke(m.radius, cx + 22, cy - 28, "end");
    }
    return ut;
  },
  formlike({ maal: m, topp = 0.35 }) {
    const liten = trekantPunkt(22, 165, 90, 68, topp);
    const stor = trekantPunkt(140, 165, 160, 121, topp);
    const eitt = ([A, Bp, C], pre) => {
      const midt = [(A[0] + Bp[0] + C[0]) / 3, (A[1] + Bp[1] + C[1]) / 3];
      return flate([A, Bp, C]) + merke(m[`${pre}_grunnlinje`], (A[0] + Bp[0]) / 2, A[1] + 20) + sidemerke(m[`${pre}_venstre`], A, C, midt, 9) + sidemerke(m[`${pre}_hogre`], Bp, C, midt, 9);
    };
    return eitt(liten, "liten") + eitt(stor, "stor");
  },
  prisme({ maal: m }) {
    const [x, y, b, h, dx, dy] = [70, 70, 140, 95, 45, -32];
    const front = [[x, y], [x + b, y], [x + b, y + h], [x, y + h]];
    const topp = [[x, y], [x + dx, y + dy], [x + b + dx, y + dy], [x + b, y]];
    const side = [[x + b, y], [x + b + dx, y + dy], [x + b + dx, y + h + dy], [x + b, y + h]];
    return flate(front) + flate(topp) + flate(side) + linje([x, y + h], [x + dx, y + h + dy]) + linje([x + dx, y + h + dy], [x + dx, y + dy]) + linje([x + dx, y + h + dy], [x + b + dx, y + h + dy]) +
      merke(m.lengd, x + b / 2, y + h + 20) + merke(m.breidd, x + b + dx / 2 + 10, y + h + dy / 2 + 12, "start") + merke(m.hogd, x - 9, y + h / 2 + 4.5, "end");
  },
  sylinder({ maal: m }) {
    const [cx, rx, ry, y1, y2] = [B / 2, 62, 16, 45, 160];
    let ut = `<path class="f-flate" d="M${cx - rx},${y1} V${y2} A${rx},${ry} 0 0 0 ${cx + rx},${y2} V${y1}"/>` +
      `<path class="f-hjelp" d="M${cx - rx},${y2} A${rx},${ry} 0 0 1 ${cx + rx},${y2}"/>` +
      `<ellipse class="f-flate" cx="${cx}" cy="${y1}" rx="${rx}" ry="${ry}"/>`;
    if (m.diameter) ut += linje([cx - rx, y1], [cx + rx, y1], "f-strek") + merke(m.diameter, cx, y1 - 20);
    if (m.radius) ut += `<circle class="f-punkt" cx="${cx}" cy="${y1}" r="2.5"/>` + linje([cx, y1], [cx + rx, y1], "f-strek") + merke(m.radius, cx + rx / 2, y1 - 20);
    return ut + merke(m.hogd, cx + rx + 9, (y1 + y2) / 2 + 4.5, "start");
  },
  kjegle({ maal: m }) {
    const [cx, rx, ry, yt, yb] = [B / 2, 70, 16, 22, 158];
    let ut = `<path class="f-flate" d="M${cx - rx},${yb} L${cx},${yt} L${cx + rx},${yb} A${rx},${ry} 0 0 1 ${cx - rx},${yb}"/>` +
      `<path class="f-hjelp" d="M${cx - rx},${yb} A${rx},${ry} 0 0 1 ${cx + rx},${yb}"/>`;
    if (m.hogd) ut += linje([cx, yt], [cx, yb]) + rettVinkel([cx, yb], 1, -1, 8) + merke(m.hogd, cx + 8, yb - 36, "start");
    if (m.radius) ut += linje([cx, yb], [cx + rx, yb]) + merke(m.radius, cx + rx / 2, yb + 32);
    return ut + sidemerke(m.sidekant, [cx + rx, yb], [cx, yt], [cx, 110]);
  },
  kule({ maal: m }) {
    const [cx, cy, r] = [B / 2, 102, 78];
    let ut = `<circle class="f-flate" cx="${cx}" cy="${cy}" r="${r}"/>` +
      `<path class="f-hjelp" d="M${cx - r},${cy} A${r},20 0 0 1 ${cx + r},${cy}"/><path class="f-strek" d="M${cx - r},${cy} A${r},20 0 0 0 ${cx + r},${cy}"/>` +
      `<circle class="f-punkt" cx="${cx}" cy="${cy}" r="2.5"/>`;
    if (m.diameter) ut += linje([cx - r, cy], [cx + r, cy]) + merke(m.diameter, cx, cy - 27);
    if (m.radius) ut += linje([cx, cy], [cx + r, cy]) + merke(m.radius, cx + r / 2, cy - 27);
    return ut;
  },
  pyramide({ maal: m }) {
    // Square base drawn as a parallelogram; the far-left base corner is hidden behind the faces.
    const [A, Bp, C, D, T] = [[70, 165], [210, 165], [255, 133], [115, 133], [162.5, 28]];
    const fot = [162.5, 149];
    let ut = flate([A, Bp, T]) + flate([Bp, C, T]) + linje(A, D) + linje(D, C) + linje(D, T);
    if (m.hogd) ut += linje(T, fot) + rettVinkel(fot, 1, -1, 7) + merke(m.hogd, fot[0] - 7, 112, "end");
    return ut + merke(m.grunnside, (A[0] + Bp[0]) / 2, A[1] + 20) + sidemerke(m.sidekant, C, T, fot);
  },
};

// ---------- data figures: a coordinate system, bar charts and histograms ----------
// These are drawn to scale from numbers in the bank, unlike the sketches above.

export const DATATYPAR = ["graf", "soyle", "histogram", "boksplott"];
const DH = 240; // viewBox height for data figures
const RAMME = { v: 46, h: 16, o: 22, u: 30 }; // plot margins: left, right, top, bottom

// Number as on the page: decimal comma, thin space as thousands separator, minus sign.
export function talTekst(n) {
  const r = Math.round(n * 1e6) / 1e6;
  const [heil, des] = String(Math.abs(r)).split(".");
  const tusen = heil.length > 4 ? heil.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : heil;
  return (r < 0 ? "−" : "") + tusen + (des ? `,${des}` : "");
}

function skala([min, max], fra, til) {
  return (v) => fra + ((v - min) / (max - min)) * (til - fra);
}

// Label every k-th tick when there are many, so labels never run into each other.
function hvar(n, maks) {
  return Math.ceil(n / maks);
}

function steg([min, max, d]) {
  const ut = [];
  for (let v = min; v <= max + d * 1e-6; v += d) ut.push(Math.round(v * 1e6) / 1e6);
  return ut;
}

// Grid, axes and tick labels. With `xkat` the x axis has categories (bar chart), not numbers.
function aksar({ x, y, xnamn, ynamn }, { xkat = null, xakseVedNull = true } = {}) {
  const [x0, x1, y0, y1] = [RAMME.v, B - RAMME.h, DH - RAMME.u, RAMME.o];
  const sy = skala(y, y0, y1);
  let ut = "";
  const ys = steg(y);
  const ky = hvar(ys.length, 11);
  ys.forEach((v, i) => (ut += linje([x0, sy(v)], [x1, sy(v)], "f-rute") + (i % ky ? "" : merke(talTekst(v), x0 - 5, sy(v) + 4, "end"))));
  let sx = null;
  if (!xkat) {
    sx = skala(x, x0, x1);
    const xs = steg(x);
    const kx = hvar(xs.length, 13);
    xs.forEach((v, i) => (ut += linje([sx(v), y0], [sx(v), y1], "f-rute") + (i % kx ? "" : merke(talTekst(v), sx(v), y0 + 15))));
  }
  // Axes through zero when zero is inside the range, else along the edge.
  const ay = xakseVedNull && y[0] < 0 && y[1] > 0 ? sy(0) : y0;
  const ax = sx && x[0] < 0 && x[1] > 0 ? sx(0) : x0;
  ut += `<line class="f-akse" x1="${x0}" y1="${r1(ay)}" x2="${x1 + 6}" y2="${r1(ay)}" marker-end="url(#f-pil)"/>`;
  ut += `<line class="f-akse" x1="${r1(ax)}" y1="${y0}" x2="${r1(ax)}" y2="${y1 - 8}" marker-end="url(#f-pil)"/>`;
  // The x axis name sits under the tick labels when the axis is the bottom edge, so bars never hide it.
  if (xnamn) ut += ay === y0 ? merke(xnamn, x1 + 6, y0 + 27, "end") : merke(xnamn, x1 + 2, ay - 7, "end");
  if (ynamn) ut += merke(ynamn, ax + 6, y1 - 6, "start");
  // A y axis that does not start at zero gets a break mark, so a cut axis is visible.
  if (xkat && y[0] > 0) ut += `<path class="f-strek" d="M${x0 - 5},${y0 - 9} l10,-4 M${x0 - 5},${y0 - 4} l10,-4"/>`;
  return { ut, sx, sy, x0, x1, y0, y1 };
}

const PIL = `<defs><marker id="f-pil" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path class="f-pilspiss" d="M0,0 L8,4 L0,8 z"/></marker></defs>`;
const STREK = ["", "7 5", "2 4"]; // solid, dashed, dotted: curves differ without colour
let klippNr = 0;

const DATA = {
  graf(f) {
    const a = aksar(f);
    const id = `f-klipp-${++klippNr}`;
    let ut = PIL + `<clipPath id="${id}"><rect x="${a.x0}" y="${a.y1}" width="${a.x1 - a.x0}" height="${a.y0 - a.y1}"/></clipPath>` + a.ut;
    const brukte = []; // label positions, so two names never land on each other
    (f.kurver ?? []).forEach((k, i) => {
      let p;
      if (k.punkt) p = k.punkt.map(([x, y]) => [x, y]);
      else {
        const fn = k.linje ? (x) => k.linje[0] * x + k.linje[1]
          : k.parabel ? (x) => k.parabel[0] * x * x + k.parabel[1] * x + k.parabel[2]
          : (x) => k.eksp[0] * k.eksp[1] ** x;
        const n = 160;
        p = Array.from({ length: n + 1 }, (_, j) => f.x[0] + ((f.x[1] - f.x[0]) * j) / n).map((x) => [x, fn(x)]);
      }
      const px = p.map(([x, y]) => [a.sx(x), a.sy(y)]);
      ut += `<polyline class="f-kurve" clip-path="url(#${id})" ${STREK[i % 3] ? `stroke-dasharray="${STREK[i % 3]}" ` : ""}points="${pkt(px)}"/>`;
      if (k.namn) {
        // Name at the last point inside the plot.
        const inne = px.filter(([x, y]) => x >= a.x0 && x <= a.x1 && y >= a.y1 && y <= a.y0);
        const [lx, ly] = inne[inne.length - 1] ?? px[px.length - 1];
        const hogre = lx > a.x1 - 20;
        const tx = hogre ? lx - 8 : lx + 6;
        let ty = Math.max(ly + (hogre ? 4 : -6), a.y1 + 12);
        while (brukte.some(([bx, by]) => Math.abs(bx - tx) < 14 && Math.abs(by - ty) < 14)) ty += 15;
        brukte.push([tx, ty]);
        ut += `<text class="f-namn" x="${r1(tx)}" y="${r1(ty)}" text-anchor="${hogre ? "end" : "start"}">${esc(k.namn)}</text>`;
      }
    });
    for (const [x, y, namn] of f.punkt ?? []) {
      ut += `<circle class="f-punkt" cx="${r1(a.sx(x))}" cy="${r1(a.sy(y))}" r="3.5"/>` + merke(namn, a.sx(x) + 6, a.sy(y) - 6, "start");
    }
    return ut;
  },
  soyle(f) {
    const serier = f.serier ?? [{ verdiar: f.verdiar }];
    const a = aksar(f, { xkat: f.kategoriar });
    const n = f.kategoriar.length;
    const bredd = (a.x1 - a.x0) / n;
    let ut = PIL + a.ut;
    f.kategoriar.forEach((kat, i) => {
      let botn = 0;
      serier.forEach((s, j) => {
        const v = s.verdiar[i];
        // A cut axis: the bar starts at the bottom of the plot, not at zero.
        const [ya, yb] = [a.sy(Math.max(botn, f.y[0])), a.sy(botn + v)];
        ut += `<rect class="f-soyle f-s${j + 1}" x="${r1(a.x0 + bredd * i + bredd * 0.18)}" y="${r1(Math.min(ya, yb))}" width="${r1(bredd * 0.64)}" height="${r1(Math.abs(ya - yb))}"/>`;
        botn += v;
      });
      // A label wider than its bar slot goes on two lines.
      const [l1, l2] = kat.length * 6.6 > bredd && kat.includes(" ") ? [kat.slice(0, kat.lastIndexOf(" ")), kat.slice(kat.lastIndexOf(" ") + 1)] : [kat, ""];
      ut += merke(l1, a.x0 + bredd * (i + 0.5), a.y0 + 14) + (l2 ? merke(l2, a.x0 + bredd * (i + 0.5), a.y0 + 25) : "");
    });
    if (serier.length > 1)
      // Legend at the top right, clear of the y axis name at the top left.
      ut += serier.map((s, j) => {
        const x = a.x1 - (serier.length - j) * 84;
        return `<rect class="f-soyle f-s${j + 1}" x="${x}" y="4" width="10" height="10"/>` + merke(s.namn, x + 14, 13, "start");
      }).join("");
    return ut;
  },
  boksplott(f) {
    // Horizontal box plots over one number line; no y axis, one row per plot.
    // Room on the left for the plot names, when there are any.
    const v = f.plott.some((p) => p.namn) ? Math.max(24, 8 + 6.6 * Math.max(...f.plott.map((p) => (p.namn ?? "").length))) : 24;
    const [x0, x1, y0] = [v, B - RAMME.h, DH - RAMME.u];
    const sx = skala(f.x, x0, x1);
    const n = f.plott.length;
    const rad = (y0 - RAMME.o) / n;
    let ut = PIL;
    const xs = steg(f.x);
    const kx = hvar(xs.length, 13);
    xs.forEach((v, i) => (ut += linje([sx(v), y0], [sx(v), RAMME.o], "f-rute") + (i % kx ? "" : merke(talTekst(v), sx(v), y0 + 15))));
    ut += `<line class="f-akse" x1="${x0}" y1="${y0}" x2="${x1 + 6}" y2="${y0}" marker-end="url(#f-pil)"/>`;
    if (f.xnamn) ut += merke(f.xnamn, x1 + 6, y0 + 27, "end");
    f.plott.forEach((p, i) => {
      const [mn, q1, md, q3, mx] = p.fem.map(sx);
      const ym = RAMME.o + rad * (i + 0.5);
      const h = Math.min(36, rad * 0.5);
      ut += linje([mn, ym], [q1, ym], "f-kurve") + linje([q3, ym], [mx, ym], "f-kurve");
      ut += linje([mn, ym - h / 3], [mn, ym + h / 3], "f-kurve") + linje([mx, ym - h / 3], [mx, ym + h / 3], "f-kurve");
      ut += `<rect class="f-soyle f-s1" x="${r1(q1)}" y="${r1(ym - h / 2)}" width="${r1(q3 - q1)}" height="${r1(h)}"/>`;
      ut += linje([md, ym - h / 2], [md, ym + h / 2], "f-kurve");
      if (p.namn) ut += merke(p.namn, x0 - 4, ym + 4, "end");
    });
    return ut;
  },
  histogram(f) {
    const x = f.x ?? [f.klasser[0][0], f.klasser[f.klasser.length - 1][1], f.klasser[0][1] - f.klasser[0][0]];
    const a = aksar({ ...f, x });
    let ut = PIL + a.ut;
    f.klasser.forEach(([fra, til], i) => {
      const [xa, xb, ya] = [a.sx(fra), a.sx(til), a.sy(f.hogder[i])];
      ut += `<rect class="f-soyle f-s1" x="${r1(xa)}" y="${r1(ya)}" width="${r1(xb - xa)}" height="${r1(a.y0 - ya)}"/>`;
    });
    return ut;
  },
};

// Returns "" for a missing or unknown figure, so a page never breaks on one.
export function figurSvg(figur) {
  if (DATA[figur?.type]) {
    const innhald = DATA[figur.type](figur);
    return `<svg class="figur figur-data" viewBox="0 0 ${B} ${DH}" role="img" aria-label="${esc(figur.alt)}">${innhald}</svg>`;
  }
  const teikn = TEIKN[figur?.type];
  if (!teikn) return "";
  const innhald = teikn({ ...figur, maal: figur.maal ?? {} });
  return `<svg class="figur" viewBox="0 0 ${B} ${H}" role="img" aria-label="${esc(figur.alt)}">${innhald}</svg>`;
}
