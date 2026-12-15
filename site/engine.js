// Adaptive engine for the 2P competence mapper. Pure functions, no DOM.
//
// Strategy per topic:
//  1. The first question is the easiest in the topic (a node at the bottom of the chain), so
//     every student is likely to start with a success. The second is in the middle of the
//     chain. After that, ask the untested node with most untested prerequisites.
//  2. Correct and sure: the node is "heilt". Its prerequisites in the same topic become
//     "truleg" (probably known), a weaker state that is shown lighter, is not counted as
//     known and is not exported. Questions marked `utlei: false` (recall) infer nothing.
//  3. Correct but guessed: the node is "delvis", and its direct prerequisites are checked.
//  4. Wrong: the node is "ikkje", and its direct prerequisites are checked ("go down the
//     chain"), also those that are only "truleg". If they hold, the node gets a second
//     question; a correct answer then lifts it to "delvis".
//  5. When nothing untested is left, one "truleg" node is spot-checked per topic.
//  6. Nodes whose prerequisite failed are not asked; they stay unknown.
//  7. A topic is one short portion: at most `maxPerTema` questions, and it ends after
//     `maxUtanRett` questions in a row without a correct answer. Then we know where to start.

export const VERDIAR = ["ikkje", "delvis", "heilt"];

export function createSession(bank, temaIds, opts = {}) {
  const rng = opts.rng ?? Math.random;
  const maxPerTema = opts.maxPerTema ?? 8;
  const maxUtanRett = opts.maxUtanRett ?? 3;
  const byNode = {};
  for (const q of bank.sporsmal) (byNode[q.node] ??= []).push(q);
  // A different question first each time when a node has several.
  for (const n of Object.keys(byNode)) byNode[n] = shuffled(byNode[n], rng).map((o) => o.x);
  return {
    bank,
    rng,
    maxPerTema,
    maxUtanRett,
    byNode,
    temaQueue: temaIds.filter((id) => bank.tema.some((t) => t.id === id)),
    temaIdx: 0,
    // node -> { verdi, kjelde: "testa" | "utleidd", sikker?, misoppfatning? }
    // `kjend` (tested results from earlier portions) lets a topic be continued instead of started over.
    status: Object.fromEntries(Object.entries(opts.kjend ?? {}).filter(([, st]) => st?.kjelde === "testa").map(([n, st]) => [n, { ...st }])),
    asked: {}, // node -> number of questions asked
    stack: [], // pending steps: { node, confirm?: boolean }
    svar: [], // answer log
    current: null,
    perTema: {},
    utanRett: {}, // tema -> questions in a row without a correct answer
    stikk: {}, // tema -> spot check done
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

const testa = (st) => st?.kjelde === "testa";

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
  const order = (n) => tema.nodar.indexOf(n);
  const inScope = scope(s, temaId);
  const score = (n) => [...ancestors(s, n)].filter((a) => !s.status[a] && s.byNode[a]).length;
  const cands = inScope.filter((n) => !s.status[n] && !blocked(s, n) && questionFor(s, n));

  if (cands.length) {
    if (!s.perTema[temaId]) {
      // First question: the easiest of the topic's own nodes, the one with least untested below it.
      // Prerequisites from outside the topic are only asked when something in the topic fails.
      const eigne = (n) => (order(n) < 0 ? 1 : 0);
      cands.sort((a, b) => eigne(a) - eigne(b) || score(a) - score(b) || order(a) - order(b));
    } else if (s.perTema[temaId] === 1) {
      // Second question: the node nearest the middle of the longest chain.
      const maks = Math.max(...cands.map(score));
      const mal = Math.round(maks / 2);
      cands.sort((a, b) => Math.abs(score(a) - mal) - Math.abs(score(b) - mal) || order(a) - order(b));
    } else {
      cands.sort((a, b) => score(b) - score(a) || order(a) - order(b));
    }
    return cands[0];
  }

  // Spot check: one "truleg" node in the middle of what was inferred.
  if (s.stikk[temaId]) return null;
  const truleg = inScope.filter((n) => s.status[n]?.verdi === "truleg" && questionFor(s, n));
  if (!truleg.length) return null;
  s.stikk[temaId] = true;
  const djupn = (n) => ancestors(s, n).size;
  truleg.sort((a, b) => djupn(a) - djupn(b) || order(a) - order(b));
  return truleg[Math.floor(truleg.length / 2)];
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

// How many nodes of the topic can still be asked, given what the session knows.
export function ledige(s, temaId) {
  return scope(s, temaId).filter((n) => !s.status[n] && !blocked(s, n) && questionFor(s, n)).length;
}

// Returns the next question (with shuffled alternatives) or null when done.
export function next(s) {
  while (s.temaIdx < s.temaQueue.length) {
    const temaId = s.temaQueue[s.temaIdx];
    const count = s.perTema[temaId] ?? 0;
    let node = null;
    let confirm = false;
    if (count < s.maxPerTema && (s.utanRett[temaId] ?? 0) < s.maxUtanRett) {
      while (s.stack.length && !node) {
        const step = s.stack.pop();
        const st = s.status[step.node];
        if (step.confirm) {
          const preOk = testablePre(s, step.node).every((p) => s.status[p]?.verdi !== "ikkje");
          if (st?.verdi === "ikkje" && testa(st) && preOk && questionFor(s, step.node)) {
            node = step.node;
            confirm = true;
          }
        } else if (!testa(st) && !blocked(s, step.node) && questionFor(s, step.node)) {
          // An inferred status never stops a check.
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

// altIndex: index into q.alternativ (original order), or null for "Veit ikkje".
export function answer(s, altIndex, sikker) {
  const { q, confirm, tema } = s.current;
  const node = q.node;
  const alt = altIndex == null ? null : q.alternativ[altIndex];
  const rett = !!alt?.rett;
  s.asked[node] = (s.asked[node] ?? 0) + 1;
  s.perTema[tema] = (s.perTema[tema] ?? 0) + 1;
  s.utanRett[tema] = rett ? 0 : (s.utanRett[tema] ?? 0) + 1;
  s.svar.push({ id: q.id, node, tema, altIndex, rett, sikker: !!sikker, misoppfatning: alt?.misoppfatning ?? null });

  if (confirm) {
    // Second chance after the prerequisites held.
    if (rett) s.status[node] = { ...s.status[node], verdi: "delvis" };
    s.current = null;
    return;
  }

  if (rett && sikker) {
    s.status[node] = { verdi: "heilt", kjelde: "testa" };
    if (q.utlei !== false) {
      const inScope = new Set(scope(s, tema));
      for (const a of ancestors(s, node)) {
        if (!s.status[a] && (inScope.has(a) || s.bank.tema.find((t) => t.id === tema).nodar.includes(a))) {
          s.status[a] = { verdi: "truleg", kjelde: "utleidd" };
        }
      }
    }
  } else if (rett) {
    s.status[node] = { verdi: "delvis", kjelde: "testa" };
    for (const p of testablePre(s, node).reverse()) s.stack.push({ node: p });
  } else {
    s.status[node] = { verdi: "ikkje", kjelde: "testa", sikker: !!sikker, misoppfatning: alt?.misoppfatning ?? null };
    if ((s.byNode[node]?.length ?? 0) > s.asked[node]) s.stack.push({ node, confirm: true });
    for (const p of testablePre(s, node).reverse()) s.stack.push({ node: p });
  }
  s.current = null;
}

// Summary: counts per topic, stop points and what is known.
export function result(s) {
  const tema = s.temaQueue.map((id) => {
    const t = s.bank.tema.find((x) => x.id === id);
    const nodar = t.nodar.map((n) => ({ id: n, ...(s.status[n] ?? { verdi: null }) }));
    const tal = { heilt: 0, truleg: 0, delvis: 0, ikkje: 0, ukjend: 0 };
    for (const n of nodar) tal[n.verdi ?? "ukjend"]++;
    return { id, namn: t.namn, nodar, tal };
  });

  // Stop points: tested, failing nodes whose own prerequisites did not fail.
  // Wrong and sure comes first: it is the strongest sign of a misconception.
  const vekt = (st) => (st.verdi === "ikkje" ? (st.sikker ? 0 : 1) : 2);
  const stopp = Object.entries(s.status)
    .filter(([, st]) => (st.verdi === "ikkje" || st.verdi === "delvis") && testa(st))
    .filter(([n]) => !(s.bank.nodar[n]?.pre ?? []).some((p) => s.status[p]?.verdi === "ikkje"))
    .map(([n, st]) => ({ node: n, ...st, djupn: ancestors(s, n).size }))
    .sort((a, b) => vekt(a) - vekt(b) || a.djupn - b.djupn);

  const kan = Object.entries(s.status)
    .filter(([, st]) => st.verdi === "heilt")
    .map(([n, st]) => ({ node: n, kjelde: st.kjelde }));

  return { tema, stopp, kan, svar: s.svar };
}

// Overlay in the fagkart format (docs/FORMAT.md § Overleggsformat, type eigenvurdering).
// Only tested results are exported: an unmarked node means unknown.
export function overlegg(s, now = new Date(), visning = "0.1.0") {
  const merke = {};
  for (const [n, st] of Object.entries(s.status)) if (VERDIAR.includes(st.verdi)) merke[n] = st.verdi;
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
