#!/usr/bin/env python3
"""Blind check of the answer keys in sporsmal/*.yaml and trening/*.yaml.

Step 1: export every task without the answer key, with the alternatives shuffled:
    python3 scripts/blindsjekk.py eksporter [--tema statistikk] > oppgaver.json
Step 2: someone who has not seen the key solves the tasks and writes {"<key>": "B", ...}.
Step 3: compare the answers with the key:
    python3 scripts/blindsjekk.py samanlikn svar.json [--tema statistikk]

A mismatch means that either the solver or the key is wrong, or that the task is ambiguous.
Each one has to be looked at by hand. The exported file is scratch work and is never committed.
"""
import argparse
import hashlib
import json
import random
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
MAPPER = ("sporsmal", "trening")
BOKSTAVAR = "ABCDE"
GREP = {
    "sporsmal": "Kva blir det spurt om?",
    "greia": "Kva handlar oppgåva om?",
    "plan": "Kva plan passar?",
}


def _is_task(node):
    alts = node.get("alternativ")
    return isinstance(alts, list) and any(isinstance(a, dict) and a.get("rett") for a in alts)


def _shuffled(key, alts):
    """Shuffle deterministically per task, so that export and comparison agree."""
    seed = int(hashlib.sha256(key.encode("utf-8")).hexdigest()[:8], 16)
    order = list(range(len(alts)))
    random.Random(seed).shuffle(order)
    return [alts[i] for i in order]


def _walk(node, path, context, out):
    if isinstance(node, list):
        for i, child in enumerate(node):
            _walk(child, [*path, str(i)], context, out)
        return
    if not isinstance(node, dict):
        return
    # A variation set has no id of its own: its aspect id identifies it.
    ident = node.get("id") or (node.get("aspekt") if isinstance(node.get("aspekt"), str) else None)
    here = [*path[:-1], str(ident)] if ident else path
    if isinstance(node.get("tekst"), list):  # a large task: the text is the context for its steps
        context = "".join(str(bit.get("t", "")) for bit in node["tekst"])
        if isinstance(node.get("figur"), dict):  # the figure of a large task belongs to its text
            context += f" [Figur: {node['figur'].get('alt', '')}]"
    if _is_task(node):
        out.append({"key": "/".join(here), "node": node, "context": context})
    for name, child in node.items():
        if name != "alternativ":
            _walk(child, [*here, name], context, out)


def collect(root=ROOT, tema=None):
    """Return every task in the banks as {key, tema, fil, oppgave, fasit}."""
    tasks = []
    for mappe in MAPPER:
        for path in sorted((root / mappe).glob("*.yaml")):
            data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
            if tema and data.get("tema") != tema:
                continue
            found = []
            _walk({k: v for k, v in data.items() if k not in ("tema", "namn")}, [mappe], None, found)
            for item in found:
                node, key = item["node"], item["key"]
                alts = _shuffled(key, node["alternativ"])
                stamme = node.get("stamme") or GREP.get(key.rsplit("/", 1)[-1], "Kva er svaret?")
                oppgave = {"key": key, "stamme": stamme}
                if item["context"]:
                    oppgave["tekst"] = item["context"]
                for field in ("leietekst", "tabell", "figur", "kode"):
                    if node.get(field):
                        oppgave[field] = node[field]
                oppgave["alternativ"] = {BOKSTAVAR[i]: a["tekst"] for i, a in enumerate(alts)}
                fasit = next(BOKSTAVAR[i] for i, a in enumerate(alts) if a.get("rett"))
                tasks.append({"key": key, "tema": data.get("tema"), "fil": f"{mappe}/{path.name}",
                              "oppgave": oppgave, "fasit": fasit})
    return tasks


def compare(tasks, answers):
    """Return (mismatches, missing): tasks answered differently from the key, and tasks not answered."""
    mismatches, missing = [], []
    for task in tasks:
        given = answers.get(task["key"])
        if given is None:
            missing.append(task["key"])
        elif str(given).strip().upper() != task["fasit"]:
            mismatches.append({"key": task["key"], "fil": task["fil"], "svar": str(given).strip().upper(),
                               "fasit": task["fasit"], "oppgave": task["oppgave"]})
    return mismatches, missing


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="kommando", required=True)
    eksporter = sub.add_parser("eksporter", help="skriv oppgåvene utan fasit til stdout")
    eksporter.add_argument("--tema")
    samanlikn = sub.add_parser("samanlikn", help="samanlikn ei svarfil med fasiten")
    samanlikn.add_argument("svarfil")
    samanlikn.add_argument("--tema")
    args = parser.parse_args(argv)

    tasks = collect(tema=args.tema)
    if args.kommando == "eksporter":
        json.dump([t["oppgave"] for t in tasks], sys.stdout, ensure_ascii=False, indent=1)
        print(f"\n{len(tasks)} oppgåver eksporterte.", file=sys.stderr)
        return 0

    answers = json.loads(Path(args.svarfil).read_text(encoding="utf-8"))
    mismatches, missing = compare(tasks, answers)
    for m in mismatches:
        alts = m["oppgave"]["alternativ"]
        print(f"AVVIK {m['key']} ({m['fil']}): svar {m['svar']} = {alts.get(m['svar'], '?')}, "
              f"fasit {m['fasit']} = {alts[m['fasit']]}")
    for key in missing:
        print(f"MANGLAR {key}")
    print(f"{len(tasks)} oppgåver, {len(mismatches)} avvik, {len(missing)} utan svar.")
    return 1 if mismatches or missing else 0


if __name__ == "__main__":
    sys.exit(main())
