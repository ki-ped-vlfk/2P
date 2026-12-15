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

// Returns "" for a missing or unknown figure, so a page never breaks on one.
export function figurSvg(figur) {
  const teikn = TEIKN[figur?.type];
  if (!teikn) return "";
  const innhald = teikn({ ...figur, maal: figur.maal ?? {} });
  return `<svg class="figur" viewBox="0 0 ${B} ${H}" role="img" aria-label="${esc(figur.alt)}">${innhald}</svg>`;
}
