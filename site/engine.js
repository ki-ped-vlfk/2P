// Adaptive engine for the 2P competence mapper. Pure functions, no DOM.
//
// Strategy per topic:
//  1. Ask the untested node with the most untested prerequisites ("start high").
//  2. Correct and sure: the node is "heilt", and its prerequisites are inferred "heilt".
//  3. Correct but guessed: the node is "delvis", and its direct prerequisites are checked.
//  4. Wrong: the node is "ikkje", and its direct prerequisites are checked ("go down the chain").
//     If they all hold, the node is asked again with its second question; a correct
//     answer then lifts it to "delvis". This way one slip does not decide a node.
//  5. Nodes whose prerequisite failed are not asked; they stay unknown.

export const VERDIAR = ["ikkje", "delvis", "heilt"];

export function createSession(bank, temaIds, opts = {}) {
  const rng = opts.rng ?? Math.random;
  const maxPerTema = opts.maxPerTema ?? 14;
  const byNode = {};
  for (const q of bank.sporsmal) (byNode[q.node] ??= []).push(q);
  return {
    bank,
    rng,
    maxPerTema,
    byNode,
    temaQueue: temaIds.filter((id) => bank.tema.some((t) => t.id === id)),
    temaIdx: 0,
    status: {}, // node -> { verdi, kjelde: "testa" | "utleidd", misoppfatning? }
    asked: {}, // node -> number of questions asked
    stack: [], // pending steps: { node, confirm?: boolean }
    svar: [], // answer log
    current: null,
    perTema: {},
  };
}

// All nodes the topic covers: its path nodes plus prerequisite nodes that have questions.
export function scope(s, temaId) {
  const tema = s.bank.tema.find((t) => t.id === temaId);
  const out = new Set(tema.nodar);
  const stack = [...tema.nodar];
  while (stack.length) {
    const n = stack.pop();
    for (const p of s.bank.nodar[n]?.pre ?? []) {
      if (!out.has(p) && s.byNode[p]) {
        out.add(p);
        stack.push(p);
      }
    }
  }
  return [...out].filter((n) => s.byNode[n]);
}

function ancestors(s, node, set = new Set()) {
  for (const p of s.bank.nodar[node]?.pre ?? []) {
    if (!set.has(p)) {
      set.add(p);
      ancestors(s, p, set);
    }
  }
  return set;
}

function testablePre(s, node) {
  return (s.bank.nodar[node]?.pre ?? []).filter((p) => s.byNode[p]);
}

function blocked(s, node) {
  for (const a of ancestors(s, node)) if (s.status[a]?.verdi === "ikkje") return true;
  return false;
}

function questionFor(s, node) {
  const list = s.byNode[node] ?? [];
  return list[s.asked[node] ?? 0] ?? null;
}

function pickStart(s, temaId) {
  const tema = s.bank.tema.find((t) => t.id === temaId);
  const order = (n) => {
    const i = tema.nodar.indexOf(n);
    return i < 0 ? -1 : i;
  };
  const cands = scope(s, temaId).filter((n) => !s.status[n] && !blocked(s, n) && questionFor(s, n));
  if (!cands.length) return null;
  const score = (n) => [...ancestors(s, n)].filter((a) => !s.status[a] && s.byNode[a]).length;
  cands.sort((a, b) => score(b) - score(a) || order(a) - order(b));
  return cands[0];
}

function shuffled(arr, rng) {
  const a = arr.map((x, i) => ({ x, i }));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function currentTema(s) {
  return s.temaQueue[s.temaIdx] ?? null;
}

// Returns the next question (with shuffled alternatives) or null when done.
export function next(s) {
  while (s.temaIdx < s.temaQueue.length) {
    const temaId = s.temaQueue[s.temaIdx];
    const count = s.perTema[temaId] ?? 0;
    let node = null;
    let confirm = false;
    if (count < s.maxPerTema) {
      while (s.stack.length && !node) {
        const step = s.stack.pop();
        if (step.confirm) {
          const st = s.status[step.node];
          const preOk = testablePre(s, step.node).every((p) => s.status[p]?.verdi !== "ikkje");
          if (st?.verdi === "ikkje" && st.kjelde === "testa" && preOk && questionFor(s, step.node)) {
            node = step.node;
            confirm = true;
          }
        } else if (!s.status[step.node] && !blocked(s, step.node) && questionFor(s, step.node)) {
          node = step.node;
        }
      }
      if (!node) node = pickStart(s, temaId);
    }
    if (!node) {
      s.stack = [];
      s.temaIdx++;
      continue;
    }
    const q = questionFor(s, node);
    s.current = {
      q,
      confirm,
      tema: temaId,
      order: shuffled(q.alternativ, s.rng).map((o) => o.i),
    };
    return s.current;
  }
  s.current = null;
  return null;
}

// altIndex: index into q.alternativ (original order), or null for "Eg veit ikkje".
export function answer(s, altIndex, sikker) {
  const { q, confirm, tema } = s.current;
  const node = q.node;
  const alt = altIndex == null ? null : q.alternativ[altIndex];
  const rett = !!alt?.rett;
  s.asked[node] = (s.asked[node] ?? 0) + 1;
  s.perTema[tema] = (s.perTema[tema] ?? 0) + 1;
  s.svar.push({ id: q.id, node, tema, altIndex, rett, sikker: !!sikker, misoppfatning: alt?.misoppfatning ?? null });

  if (confirm) {
    // Second chance after the prerequisites held.
    if (rett) s.status[node] = { ...s.status[node], verdi: "delvis" };
    s.current = null;
    return;
  }

  if (rett && sikker) {
    s.status[node] = { verdi: "heilt", kjelde: "testa" };
    for (const a of ancestors(s, node)) {
      if (!s.status[a]) s.status[a] = { verdi: "heilt", kjelde: "utleidd" };
    }
  } else if (rett) {
    s.status[node] = { verdi: "delvis", kjelde: "testa" };
    for (const p of testablePre(s, node).reverse()) s.stack.push({ node: p });
  } else {
    s.status[node] = { verdi: "ikkje", kjelde: "testa", misoppfatning: alt?.misoppfatning ?? null };
    if ((s.byNode[node]?.length ?? 0) > s.asked[node]) s.stack.push({ node, confirm: true });
    for (const p of testablePre(s, node).reverse()) s.stack.push({ node: p });
  }
  s.current = null;
}

// Summary for the result screen.
export function result(s) {
  const tema = s.temaQueue.map((id) => {
    const t = s.bank.tema.find((x) => x.id === id);
    const nodar = t.nodar.map((n) => ({ id: n, ...(s.status[n] ?? { verdi: null }) }));
    const tal = { heilt: 0, delvis: 0, ikkje: 0, ukjend: 0 };
    for (const n of nodar) tal[n.verdi ?? "ukjend"]++;
    return { id, namn: t.namn, nodar, tal };
  });

  // Stop points: failing nodes whose own prerequisites did not fail.
  const stopp = Object.entries(s.status)
    .filter(([, st]) => st.verdi !== "heilt" && st.kjelde === "testa")
    .filter(([n]) => !(s.bank.nodar[n]?.pre ?? []).some((p) => s.status[p]?.verdi === "ikkje"))
    .map(([n, st]) => ({ node: n, ...st, djupn: ancestors(s, n).size }))
    .sort((a, b) => (a.verdi === b.verdi ? 0 : a.verdi === "ikkje" ? -1 : 1) || a.djupn - b.djupn);

  const kan = Object.entries(s.status)
    .filter(([, st]) => st.verdi === "heilt")
    .map(([n, st]) => ({ node: n, kjelde: st.kjelde }));

  return { tema, stopp, kan, svar: s.svar };
}

// Overlay in the fagkart format (docs/FORMAT.md § Overleggsformat, type eigenvurdering).
export function overlegg(s, now = new Date(), visning = "0.1.0") {
  const merke = {};
  for (const [n, st] of Object.entries(s.status)) merke[n] = st.verdi;
  const notat = result(s)
    .stopp.filter((x) => x.misoppfatning)
    .map((x) => ({ node: x.node, tekst: `Kartleggaren: svaret tyder på denne misoppfatninga: ${x.misoppfatning}` }));
  return {
    format: "fagkart-overlegg/1",
    kart: s.bank.kart.kode,
    kartversjon: s.bank.kart.versjon,
    namn: "Mi eigenvurdering",
    type: "eigenvurdering",
    oppdatert: isoLocal(now),
    visning,
    skala: VERDIAR,
    merke,
    ...(notat.length ? { notat } : {}),
  };
}

function isoLocal(d) {
  const pad = (x) => String(Math.abs(Math.trunc(x))).padStart(2, "0");
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`
  );
}
