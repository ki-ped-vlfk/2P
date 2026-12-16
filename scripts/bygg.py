#!/usr/bin/env python3
"""Build site/data/kartleggar.json from data/2P.json and sporsmal/*.yaml.

Validates every question against the map: the node must exist, exactly one
alternative is correct, every wrong alternative names a misconception, and
dollar signs are balanced. Exits with code 1 on any error.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import yaml

from figur import check_figur

ROOT = Path(__file__).resolve().parent.parent
KART = ROOT / "data" / "2P.json"
SPORSMAL = ROOT / "sporsmal"
UT = ROOT / "site" / "data" / "kartleggar.json"
UT_KART = ROOT / "site" / "data" / "omgrepskart.json"

LOEYPE = "dette-maa-alle-kunne"
FORKUNNSKAP = "forkunnskap"


def dollars_balanced(text: str) -> bool:
    # Ignore escaped dollars and dollars inside `code`.
    stripped = re.sub(r"`[^`]*`", "", text).replace(r"\$", "")
    return stripped.count("$") % 2 == 0


def check_text(errors: list[str], where: str, text) -> None:
    if not isinstance(text, str) or not text.strip():
        errors.append(f"{where}: manglar tekst")
    elif not dollars_balanced(text):
        errors.append(f"{where}: ujamt tal på $ i «{text}»")


def visible_length(text: str) -> int:
    """Approximate length of an alternative as the pupil sees it (LaTeX markup removed)."""
    t = re.sub(r"\\d?frac\{([^{}]*)\}\{([^{}]*)\}", r"\1/\2", text)
    t = re.sub(r"\\(?:text|mathrm)\{([^{}]*)\}", r"\1", t)
    t = t.replace(r"\,", " ").replace("{,}", ",").replace(r"\%", "%")
    t = re.sub(r"\\[a-zA-Z]+", "x", t)
    t = re.sub(r"[${}\\`]", "", t)
    return len(re.sub(r"\s+", " ", t).strip())


def check_longest(errors: list[str], where: str, alt, kortast: list[bool] | None = None) -> None:
    """The correct alternative must not stand out by its length.

    Pupils tend to pick the longest alternative, so the one with the most text
    must be a distractor. The correct one may not be clearly shorter than every
    distractor either (more than 8 characters and 50 % shorter than the shortest
    distractor). Alternatives that differ only in their numbers (same words and
    unit) are exempt.
    """
    tekstar = [a.get("tekst") for a in alt or []]
    if len(tekstar) < 2 or not all(isinstance(t, str) for t in tekstar):
        return
    if len({re.sub(r"[\d\s.,+\-−]|\\,|\{,\}", "", t) for t in tekstar}) == 1:
        return
    rette = [visible_length(a["tekst"]) for a in alt if a.get("rett")]
    feil = [visible_length(a["tekst"]) for a in alt if not a.get("rett")]
    if kortast is not None and len(rette) == 1 and feil:
        kortast.append(rette[0] < min(feil))
    if len(rette) == 1 and feil and rette[0] > max(feil):
        errors.append(f"{where}: det rette alternativet har mest tekst. Det lengste alternativet skal vere ein distraktor")
    # Nor may the correct one stand out as clearly shorter than every distractor.
    elif len(rette) == 1 and feil and min(feil) - rette[0] > 8 and min(feil) > 1.5 * rette[0]:
        errors.append(f"{where}: det rette alternativet er tydeleg kortast. Jamn ut lengdene på alternativa")


MAKS_KORTAST = 0.4


def check_shortest_share(errors: list[str], where: str, kortast: list[bool]) -> None:
    """Across a topic the correct alternative must not be the shortest one too often."""
    if len(kortast) >= 10 and sum(kortast) > MAKS_KORTAST * len(kortast):
        errors.append(
            f"{where}: det rette alternativet er kortast i {sum(kortast)} av {len(kortast)} alternativlister. "
            f"Høgst {MAKS_KORTAST:.0%} er lov, så jamn ut lengdene"
        )


def load_tema_files(folder: Path) -> list[dict]:
    return [yaml.safe_load(p.read_text(encoding="utf-8")) | {"_fil": p.name}
            for p in sorted(folder.glob("*.yaml"))]


def build(kart: dict, tema_filer: list[dict]) -> tuple[dict, list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    nodar = {n["id"]: n for n in kart["nodar"]}
    klyngjer = {k["id"]: k for k in kart["klyngjer"]}
    pre: dict[str, list[str]] = {}
    for k in kart["kantar"]:
        if k["type"] == "byggjer_paa":
            pre.setdefault(k["fra"], []).append(k["til"])
    loeype = next(l for l in kart["loeyper"] if l["id"] == LOEYPE)["nodar"]

    sporsmal: list[dict] = []
    tema_ut: list[dict] = []
    seen_ids: set[str] = set()

    # Themes come out in the order of the map, not in file name order.
    rekkjefolgje = list(klyngjer)
    tema_filer = sorted(tema_filer, key=lambda f: rekkjefolgje.index(f["tema"]) if f.get("tema") in klyngjer else len(rekkjefolgje))
    for fil in tema_filer:
        namn = fil["_fil"]
        tema = fil.get("tema")
        if tema not in klyngjer or tema == FORKUNNSKAP:
            errors.append(f"{namn}: «{tema}» er ikkje ei klynge i kartet")
            continue
        tema_nodar = [n for n in loeype if nodar[n].get("klynge") == tema]
        tema_ut.append({"id": tema, "namn": fil.get("namn") or klyngjer[tema]["namn"], "nodar": tema_nodar})

        kortast: list[bool] = []
        for i, q in enumerate(fil.get("sporsmal") or []):
            qid = q.get("id") or f"#{i + 1}"
            where = f"{namn} {qid}"
            if qid in seen_ids:
                errors.append(f"{where}: ID-en er brukt før")
            seen_ids.add(qid)

            node = q.get("node")
            if node not in nodar:
                errors.append(f"{where}: noden «{node}» finst ikkje i kartet")
                continue
            if nodar[node].get("utgaatt"):
                errors.append(f"{where}: noden «{node}» er utgått")
            if nodar[node].get("klynge") not in (tema, FORKUNNSKAP):
                errors.append(f"{where}: noden «{node}» høyrer ikkje til klynga «{tema}» eller forkunnskapar")
            if q.get("del") not in (1, 2):
                errors.append(f"{where}: del må vere 1 eller 2")

            check_text(errors, f"{where} stamme", q.get("stamme"))
            check_text(errors, f"{where} kritisk_aspekt", q.get("kritisk_aspekt"))
            check_text(errors, f"{where} forklaring", q.get("forklaring"))

            alt = q.get("alternativ") or []
            if not 2 <= len(alt) <= 5:
                errors.append(f"{where}: treng 2 til 5 alternativ")
            if sum(1 for a in alt if a.get("rett")) != 1:
                errors.append(f"{where}: nøyaktig eitt alternativ skal vere rett")
            check_longest(errors, where, alt, kortast)
            for j, a in enumerate(alt):
                check_text(errors, f"{where} alternativ {j + 1}", a.get("tekst"))
                if not a.get("rett"):
                    check_text(errors, f"{where} alternativ {j + 1} misoppfatning", a.get("misoppfatning"))

            tabell = q.get("tabell")
            if tabell:
                for celle in [*tabell.get("hovud", []), *(c for r in tabell.get("rader", []) for c in r)]:
                    check_text(errors, f"{where} tabell", str(celle))
            figur = check_figur(errors, where, q.get("figur"))

            sporsmal.append({
                "id": qid,
                "tema": tema,
                "node": node,
                "del": q.get("del"),
                "kritisk_aspekt": q.get("kritisk_aspekt"),
                "stamme": q.get("stamme"),
                **({"tabell": tabell} if tabell else {}),
                **({"figur": figur} if figur else {}),
                **({"kode": q["kode"].rstrip("\n")} if q.get("kode") else {}),
                "alternativ": [
                    {"tekst": a["tekst"], **({"rett": True} if a.get("rett") else {"misoppfatning": a.get("misoppfatning")})}
                    for a in alt
                ],
                "forklaring": q.get("forklaring"),
                **({"utlei": False} if q.get("utlei") is False else {}),
            })

        check_shortest_share(errors, namn, kortast)
        utan = [n for n in tema_nodar if not any(s["node"] == n for s in sporsmal)]
        if utan:
            warnings.append(f"{namn}: nodar i kjerneløypa utan spørsmål: {', '.join(utan)}")

    # The simplified map: every topic group and cluster of the core path, in path order.
    kart_ut = []
    for g in kart["temagrupper"]:
        klyngjer_ut = []
        for k in g["klyngjer"]:
            k_nodar = [n for n in loeype if nodar[n].get("klynge") == k]
            if k_nodar:
                klyngjer_ut.append({"id": k, "namn": klyngjer[k]["namn"], "nodar": k_nodar,
                                    "kartlegg": any(t["id"] == k for t in tema_ut)})
        if klyngjer_ut:
            kart_ut.append({"id": g["id"], "namn": g["namn"], "farge": g.get("farge"), "klyngjer": klyngjer_ut})

    # Every node on the path, every question target, and their ancestors.
    trengst: set[str] = set()
    stack = [s["node"] for s in sporsmal] + list(loeype)
    while stack:
        n = stack.pop()
        if n in trengst or n not in nodar:
            continue
        trengst.add(n)
        stack.extend(pre.get(n, []))

    forkunnskap = [n for n in sorted(trengst)
                   if nodar[n].get("klynge") == FORKUNNSKAP and any(s["node"] == n for s in sporsmal)]

    bank = {
        "format": "kartleggar/1",
        "kart": {"kode": kart["kode"], "versjon": kart["versjon"], "namn": kart["namn"]},
        "tema": tema_ut,
        "kartgrupper": kart_ut,
        "forkunnskap": forkunnskap,
        "nodar": {
            n: {
                "namn": nodar[n]["namn"],
                "klynge": nodar[n].get("klynge"),
                "nivaa": nodar[n].get("nivaa"),
                "tekst_elev": nodar[n].get("tekst_elev"),
                "doeme": nodar[n].get("doeme"),
                "misoppfatning": nodar[n].get("misoppfatning"),
                "pre": [p for p in pre.get(n, []) if p in nodar],
            }
            for n in sorted(trengst)
        },
        "sporsmal": sporsmal,
    }
    return bank, errors, warnings


def omgrepskart(kart: dict) -> dict:
    """Compact data for the illustrated concept map (site/omgrepskart.js).

    N: id -> [namn, klynge, nivaa, tekst_elev, doeme, misoppfatning], ids without the "2P/" prefix.
    K: [fra, til, "b" | "f"]: builds on / uses, or easily confused with (once per pair).
    L: the core path. KL: cluster names.
    """
    nodar = [n for n in kart["nodar"] if n.get("type") != "kompetansemaal"]
    ids = {n["id"] for n in nodar}
    kort = lambda i: i.split("/", 1)[1]
    n_ut = {
        kort(n["id"]): [n["namn"], n["klynge"], n.get("nivaa", 1), n.get("tekst_elev", ""), n.get("doeme", ""), n.get("misoppfatning", "")]
        for n in nodar
    }
    kantar, sett = [], set()
    for k in kart["kantar"]:
        if k["fra"] not in ids or k["til"] not in ids or k["type"] not in ("byggjer_paa", "brukar", "forvekslast_med"):
            continue
        slag = "f" if k["type"] == "forvekslast_med" else "b"
        par = (kort(k["fra"]), kort(k["til"]))
        nokkel = tuple(sorted(par)) if slag == "f" else par
        if nokkel in sett:
            continue
        sett.add(nokkel)
        kantar.append([*par, slag])
    loeype = next(l for l in kart["loeyper"] if l["id"] == LOEYPE)
    return {
        "N": n_ut,
        "K": kantar,
        "L": [kort(i) for i in loeype["nodar"] if i in ids],
        "KL": {k["id"]: k["namn"] for k in kart["klyngjer"]},
    }


def main() -> int:
    kart = json.loads(KART.read_text(encoding="utf-8"))
    bank, errors, warnings = build(kart, load_tema_files(SPORSMAL))
    for w in warnings:
        print(f"Merk: {w}")
    if errors:
        for e in errors:
            print(f"Feil: {e}", file=sys.stderr)
        return 1
    UT.parent.mkdir(parents=True, exist_ok=True)
    UT.write_text(json.dumps(bank, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Skreiv {UT.relative_to(ROOT)}: {len(bank['sporsmal'])} spørsmål, {len(bank['tema'])} tema.")
    UT_KART.write_text(json.dumps(omgrepskart(kart), ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Skreiv {UT_KART.relative_to(ROOT)}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
