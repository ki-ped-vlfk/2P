// Simple line illustrations for each cluster. 48×48, stroke follows currentColor.
const svg = (body) =>
  `<svg viewBox="0 0 48 48" width="48" height="48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const RAA = {
  // A percent sign beside a rising growth curve.
  prosent: `<circle cx="11" cy="13" r="4"/><circle cx="23" cy="27" r="4"/><path d="M24 10 10 30"/>
    <path d="M28 40c6 0 10-4 12-10s3-14 4-20"/><path d="M40 13l4-3 2 4"/><path d="M4 40h40"/>`,
  // A balance scale: both sides are equal.
  likningar: `<path d="M24 8v32"/><path d="M14 40h20"/><path d="M8 14h32"/>
    <path d="M8 14 3 26h10z"/><path d="M40 14l-5 12h10z"/><circle cx="24" cy="8" r="2"/>`,
  // A number line with an open interval and a "less than" sign.
  ulikskapar: `<path d="M4 34h40"/><path d="M10 31v6M24 31v6M38 31v6"/><circle cx="24" cy="34" r="3"/>
    <path d="M27 34h15" stroke-width="4"/><path d="M30 8 16 16l14 8"/>`,
  // A price tag with an arrow up: prices and index.
  indeksar: `<path d="M6 22 22 6h14v14L20 36z"/><circle cx="30" cy="12" r="2.5"/>
    <path d="M38 44V28"/><path d="M33 33l5-5 5 5"/>`,
  // A piggy bank with a coin.
  "personleg-okonomi": `<path d="M10 24c0-7 7-12 16-12s16 5 16 12-5 11-9 12v5h-5v-4h-6v4h-5v-5c-4-1-7-5-7-12z"/>
    <path d="M10 24H6"/><circle cx="33" cy="21" r="1.2" fill="currentColor"/><path d="M22 13v-1"/>
    <circle cx="22" cy="6" r="3.5"/>`,
  // A bar chart with a dashed mean line.
  statistikk: `<path d="M6 42h36"/><rect x="9" y="26" width="6" height="16"/><rect x="19" y="14" width="6" height="28"/>
    <rect x="29" y="20" width="6" height="22"/><path d="M5 22h38" stroke-dasharray="3 3"/>`,
  // A small table with a magnifying glass.
  datasett: `<rect x="4" y="6" width="26" height="24" rx="2"/><path d="M4 14h26M4 22h26M14 6v24"/>
    <circle cx="32" cy="32" r="7"/><path d="M37 37l7 7"/>`,
  // A right triangle and a circle.
  geometri: `<path d="M6 40V12l26 28z"/><path d="M6 34h6v6"/><circle cx="35" cy="14" r="8"/><path d="M35 14h8"/>`,
};

export const IKON = Object.fromEntries(Object.entries(RAA).map(([k, v]) => [k, svg(v)]));
// The bare strokes, for drawing an icon inside another SVG (the home map).
export const IKONSTREK = RAA;
