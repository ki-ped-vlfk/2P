// Result code: what a pupil shares with the teacher. Pure functions, no DOM.
//
// The code holds a status per node and nothing else: no name, no answers, no times.
// Layout of the bytes (before base64url):
//   2 bytes  day number since 2026-01-01, so the teacher can see how old a code is
//   n bytes  one nibble per node in KODEINDEKS order: bit 3 = done in the trainer,
//            bits 0-2 = status. Trailing empty nodes are left out.
//   2 bytes  checksum, so a code that was cut or mistyped is rejected
// The text form is "2P.1." + base64url. The 1 is the version of this layout.

import { KODEINDEKS } from "./kodeindeks.js";

export const PREFIKS = "2P.1.";
// Finds codes in any pasted text.
export const KODEMONSTER = /2P\.1\.[A-Za-z0-9_-]{6,}/g;

const STATUS = [
  null,
  { verdi: "ikkje", kjelde: "testa", sikker: false },
  { verdi: "ikkje", kjelde: "testa", sikker: true },
  { verdi: "delvis", kjelde: "testa" },
  { verdi: "heilt", kjelde: "testa" },
  { verdi: "truleg", kjelde: "utleidd" },
];
const DAG = 86400000;
const START = Date.UTC(2026, 0, 1);
const ALFABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function statuskode(st) {
  if (!st) return 0;
  if (st.kjelde === "utleidd" || st.verdi === "truleg") return 5;
  if (st.verdi === "heilt") return 4;
  if (st.verdi === "delvis") return 3;
  if (st.verdi === "ikkje") return st.sikker ? 2 : 1;
  return 0;
}

function sjekksum(bytes) {
  let h = 0x811c9dc5;
  for (const c of PREFIKS) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  h = (h ^ (h >>> 16)) & 0xffff;
  return [h >> 8, h & 0xff];
}

function tilTekst(bytes) {
  let ut = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const teikn = [n >> 18, (n >> 12) & 63, (n >> 6) & 63, n & 63].map((x) => ALFABET[x]);
    ut += teikn.slice(0, Math.min(4, bytes.length - i + 1)).join("");
  }
  return ut;
}

function fraTekst(tekst) {
  if (tekst.length % 4 === 1) throw new Error("lengd");
  const bytes = [];
  for (let i = 0; i < tekst.length; i += 4) {
    const del = tekst.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) {
      const v = k < del.length ? ALFABET.indexOf(del[k]) : 0;
      if (v < 0) throw new Error("teikn");
      n = (n << 6) | v;
    }
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255);
    if (del.length < 4) bytes.length -= 4 - del.length;
  }
  return bytes;
}

// status: node -> { verdi, kjelde, sikker? } as the mapper stores it.
// trena: node ids that are done in the trainer.
export function lagKode(status, trena = [], dato = new Date()) {
  const ferdig = new Set(trena);
  const nibblar = KODEINDEKS.map((id) => statuskode(status[id]) | (ferdig.has(id) ? 8 : 0));
  while (nibblar.length && !nibblar.at(-1)) nibblar.pop();
  if (nibblar.length % 2) nibblar.push(0);
  const dag = Math.max(0, Math.min(0xffff, Math.floor((Date.UTC(dato.getFullYear(), dato.getMonth(), dato.getDate()) - START) / DAG)));
  const bytes = [dag >> 8, dag & 0xff];
  for (let i = 0; i < nibblar.length; i += 2) bytes.push((nibblar[i] << 4) | nibblar[i + 1]);
  return PREFIKS + tilTekst([...bytes, ...sjekksum(bytes)]);
}

// Returns { dato: "YYYY-MM-DD", status, trena } or throws when the code is not valid.
export function lesKode(kode) {
  const k = String(kode).trim();
  if (!k.startsWith(PREFIKS)) throw new Error("Ikkje ein 2P-kode");
  let alle;
  try {
    alle = fraTekst(k.slice(PREFIKS.length));
  } catch {
    throw new Error("Koden er ikkje heil");
  }
  if (alle.length < 4) throw new Error("Koden er ikkje heil");
  const bytes = alle.slice(0, -2);
  const [a, b] = sjekksum(bytes);
  if (a !== alle.at(-2) || b !== alle.at(-1)) throw new Error("Koden er ikkje heil");
  const status = {};
  const trena = [];
  bytes.slice(2).forEach((byte, i) => {
    [byte >> 4, byte & 15].forEach((nib, j) => {
      const id = KODEINDEKS[i * 2 + j];
      if (!id) return;
      const st = STATUS[nib & 7];
      if (st) status[id] = { ...st };
      if (nib & 8) trena.push(id);
    });
  });
  const dato = new Date(START + ((bytes[0] << 8) | bytes[1]) * DAG).toISOString().slice(0, 10);
  return { dato, status, trena };
}
