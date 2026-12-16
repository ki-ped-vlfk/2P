#!/usr/bin/env python3
"""Build site/data/trening.json from data/2P.json and trening/*.yaml.

The training bank has two tracks (see trening/README.md):
  1. Sub-skills: per critical aspect a variation set (contrast pair, generalization),
     and per node fusion tasks marked Del 1 or Del 2.
  2. Breaking down large tasks: a task text in segments and four short moves.

Several files may share a `tema`; they are merged. Exits with code 1 on any error.
"""
from __future__ import annotations

import hashlib
import json
import random
import re
import sys
from pathlib import Path

from figur import check_figur
from bygg import FORKUNNSKAP, KART, LOEYPE, ROOT, check_longest, check_shortest_share, check_text, load_tema_files

TRENING = ROOT / "trening"
UT = ROOT / "site" / "data" / "trening.json"
NODAR_UT = ROOT / "site" / "data" / "trening-nodar.json"
ROLLER = (None, "fakta", "stoy", "sporsmal")


# A number as written in the bank: thin-space thousands ("10\,000"), decimal comma ("2{,}5").
TAL = r"-?\d+(?:(?:\\,|\\ )\d{3})*(?:\{,\}\d+)?"
# Unit tokens allowed inside the math after the number.
EINING_MATTE = re.compile(r"(\\pi|\\%|\\text\{[^{}$]*\}|\^[23]|\\,|\\ |\s)*")
SVAR = re.compile(r"\$(?P<fore>[a-zA-Z]\s*=\s*)?(?P<tal>" + TAL + r")(?P<matte>[^$]*)\$(?P<etter>[^$\d]*)")


def tal_verdi(s: str) -> tuple[float, int]:
    """The value of a bank number and its count of decimals."""
    s = s.replace("\\,", "").replace("\\ ", "").replace("{,}", ".")
    return float(s), len(s.split(".")[1]) if "." in s else 0


def les_talsvar(tekst: str):
    """Split an alternative like '$2{,}7$ timar' or '$x = 4$' into (fore, value, decimals, etter), else None."""
    tekst = str(tekst).strip()
    if re.fullmatch(r"\d+", tekst):
        return ("", float(tekst), 0, "")
    m = SVAR.fullmatch(tekst)
    if not m or EINING_MATTE.fullmatch(m["matte"]) is None:
        return None
    verdi, desimalar = tal_verdi(m["tal"])
    matte = re.sub(r"^(\\,|\\ |\s)+", "", m["matte"]).strip()
    etter = " ".join(x for x in (f"${matte}$" if matte else "", m["etter"].strip()) if x)
    fore = f"${m['fore'].strip()}$" if m["fore"] else ""
    return (fore, verdi, desimalar, etter)


def talsvar(alternativ: list[dict]):
    """A number answer for a task whose alternatives are all numbers with the same unit.

    Returns {felt: [{fore, etter, verdi, desimalar}], feil: [{verdiar, alt}]} or None. The pupil types the
    number; a typed value equal to a wrong alternative gets that alternative's misconception.
    """
    lesne = [les_talsvar(a.get("tekst", "")) for a in alternativ]
    if any(x is None for x in lesne):
        return None
    if len({(x[0], x[3]) for x in lesne}) != 1 or len({x[1] for x in lesne}) != len(lesne):
        return None
    rett = next(x for x, a in zip(lesne, alternativ) if a.get("rett"))
    return {
        "felt": [{"fore": rett[0], "etter": rett[3], "verdi": rett[1], "desimalar": rett[2]}],
        "feil": [{"verdiar": [x[1]], "alt": i} for i, (x, a) in enumerate(zip(lesne, alternativ)) if not a.get("rett")],
    }


def tal_i_tekst(tekst: str) -> list[float]:
    """Every bank number inside the math or code of a text, in order (exponents of units left out)."""
    segment = re.findall(r"\$([^$]*)\$|`([^`]*)`", str(tekst))
    return [tal_verdi(m)[0] for seg in segment for m in re.findall(TAL, re.sub(r"\^\d", "", "".join(seg)))]


def feil_fleire(felt: list[dict], alternativ: list[dict]) -> list[dict]:
    """Map wrong alternatives to typed values for a task with given number fields.

    Works when the correct alternative states exactly the field values, in field order; each wrong
    alternative with as many numbers then counts as a known wrong answer.
    """
    rett = next((a for a in alternativ if a.get("rett")), None)
    if rett is None or tal_i_tekst(rett.get("tekst", "")) != [f["verdi"] for f in felt]:
        return []
    ut = []
    for i, a in enumerate(alternativ):
        verdiar = tal_i_tekst(a.get("tekst", ""))
        if not a.get("rett") and len(verdiar) == len(felt):
            ut.append({"verdiar": verdiar, "alt": i})
    return ut


class Checker:
    def __init__(self, nodar: dict, tema: str):
        self.nodar = nodar
        self.tema = tema
        self.errors: list[str] = []
        self.ids: set[str] = set()
        self.aspekt: dict[str, dict] = {}
        self.kortast: list[bool] = []

    def err(self, where: str, msg: str) -> None:
        self.errors.append(f"{where}: {msg}")

    def new_id(self, where: str, item: dict) -> str:
        iid = item.get("id")
        if not isinstance(iid, str) or not iid:
            self.err(where, "manglar id")
            return "?"
        if iid in self.ids:
            self.err(f"{where} {iid}", "ID-en er brukt før")
        self.ids.add(iid)
        return iid

    def node(self, where: str, node) -> bool:
        if node not in self.nodar:
            self.err(where, f"noden «{node}» finst ikkje i kartet")
            return False
        if self.nodar[node].get("utgaatt"):
            self.err(where, f"noden «{node}» er utgått")
        if self.nodar[node].get("klynge") not in (self.tema, FORKUNNSKAP):
            self.err(where, f"noden «{node}» høyrer ikkje til klynga «{self.tema}» eller forkunnskapar")
        return True

    def alternativ(self, where: str, alt, feilfelt: str = "misoppfatning") -> list[dict]:
        alt = alt or []
        if not 2 <= len(alt) <= 5:
            self.err(where, "treng 2 til 5 alternativ")
        if sum(1 for a in alt if a.get("rett")) != 1:
            self.err(where, "nøyaktig eitt alternativ skal vere rett")
        check_longest(self.errors, where, alt, self.kortast)
        ut = []
        for j, a in enumerate(alt):
            check_text(self.errors, f"{where} alternativ {j + 1}", a.get("tekst"))
            if a.get("rett"):
                ut.append({"tekst": a.get("tekst"), "rett": True})
                continue
            check_text(self.errors, f"{where} alternativ {j + 1} {feilfelt}", a.get(feilfelt))
            o = {"tekst": a.get("tekst"), feilfelt: a.get(feilfelt)}
            if a.get("aspekt") is not None:
                if a["aspekt"] not in self.aspekt:
                    self.err(f"{where} alternativ {j + 1}", f"aspektet «{a['aspekt']}» finst ikkje")
                o["aspekt"] = a["aspekt"]
            ut.append(o)
        # The files list the correct alternative first. Shuffle here, with a seed from the task,
        # so the order is stable between builds and the position never gives the answer away.
        seed = int(hashlib.sha256(where.encode("utf-8")).hexdigest()[:8], 16)
        random.Random(seed).shuffle(ut)
        return ut

    def talsvar(self, where: str, q: dict, o: dict):
        """Number answer for a Del 1 task: given as `talsvar` in the bank, or read from the alternatives.

        `talsvar: false` keeps the task as multiple choice. A list gives one field per number:
        [{etikett, verdi, eining}], for tasks that ask for more than one number.
        """
        gitt = q.get("talsvar")
        if gitt is False:
            return None
        if gitt is None:
            return talsvar(o["alternativ"])
        if not isinstance(gitt, list) or not gitt:
            self.err(where, "talsvar må vere ei liste med felt, eller false")
            return None
        felt = []
        for j, f in enumerate(gitt):
            if not isinstance(f, dict) or not isinstance(f.get("verdi"), (int, float)):
                self.err(where, f"talsvar {j + 1} treng eit tal i verdi")
                continue
            for k in ("etikett", "eining"):
                if f.get(k) is not None:
                    check_text(self.errors, f"{where} talsvar {j + 1} {k}", f[k])
            tekst = repr(float(f["verdi"])).rstrip("0").rstrip(".")
            felt.append({"etikett": f.get("etikett", ""), "fore": "", "etter": f.get("eining", ""),
                         "verdi": float(f["verdi"]), "desimalar": len(tekst.split(".")[1]) if "." in tekst else 0})
        if len(felt) > 1 and any(not f["etikett"] for f in felt):
            self.err(where, "talsvar med fleire felt treng etikett på kvart felt")
        return {"felt": felt, "feil": feil_fleire(felt, o["alternativ"])}

    def oppgave(self, where: str, q: dict, node: str, del_: int) -> dict:
        qid = self.new_id(where, q)
        where = f"{where} {qid}"
        check_text(self.errors, f"{where} stamme", q.get("stamme"))
        check_text(self.errors, f"{where} forklaring", q.get("forklaring"))
        tabell = q.get("tabell")
        if tabell:
            for celle in [*tabell.get("hovud", []), *(c for r in tabell.get("rader", []) for c in r)]:
                check_text(self.errors, f"{where} tabell", str(celle))
        figur = check_figur(self.errors, where, q.get("figur"))
        return {
            "id": qid, "node": node, "del": del_,
            "stamme": q.get("stamme"),
            **({"tabell": tabell} if tabell else {}),
            **({"figur": figur} if figur else {}),
            **({"kode": q["kode"].rstrip("\n")} if q.get("kode") else {}),
            "alternativ": self.alternativ(where, q.get("alternativ")),
            "forklaring": q.get("forklaring"),
        }


def build_tema(nodar: dict, loeype: list[str], tema: str, filer: list[dict]) -> tuple[dict, list[str], list[str]]:
    c = Checker(nodar, tema)
    warnings: list[str] = []
    namn = "+".join(f["_fil"] for f in filer)

    for f in filer:
        for a in f.get("aspekt") or []:
            where = f"{f['_fil']} aspekt {a.get('id')}"
            if a.get("id") in c.aspekt:
                c.err(where, "aspekt-ID-en er brukt før")
            check_text(c.errors, f"{where} tekst", a.get("tekst"))
            if c.node(where, a.get("node")):
                c.aspekt[a["id"]] = {"id": a["id"], "node": a["node"], "tekst": a.get("tekst")}

    sett_ut, fusjon_ut, store_ut = [], [], []
    for f in filer:
        fil = f["_fil"]
        for s in f.get("sett") or []:
            where = f"{fil} sett {s.get('aspekt')}"
            asp = c.aspekt.get(s.get("aspekt"))
            if not asp:
                c.err(where, "aspektet finst ikkje")
                continue
            if any(x["aspekt"] == asp["id"] for x in sett_ut):
                c.err(where, "aspektet har alt eit sett")
            node = asp["node"]
            k = s.get("kontrast") or {}
            g = s.get("generalisering") or {}
            check_text(c.errors, f"{where} kontrast leietekst", k.get("leietekst"))
            check_text(c.errors, f"{where} generalisering leietekst", g.get("leietekst"))
            par = k.get("par") or []
            if len(par) != 2:
                c.err(where, "kontrasten skal ha nøyaktig to oppgåver")
            kvifor = k.get("kvifor") or {}
            check_text(c.errors, f"{where} kvifor stamme", kvifor.get("stamme"))
            gen = g.get("oppgaver") or []
            if len(gen) < 3:
                c.err(where, "generaliseringa treng minst tre oppgåver")
            sett_ut.append({
                "aspekt": asp["id"], "node": node,
                "kontrast": {
                    "leietekst": k.get("leietekst"),
                    "par": [c.oppgave(f"{where} kontrast", q, node, 1) for q in par],
                    "kvifor": {"stamme": kvifor.get("stamme"),
                               "alternativ": c.alternativ(f"{where} kvifor", kvifor.get("alternativ"), "hint")},
                },
                "generalisering": {
                    "leietekst": g.get("leietekst"),
                    "oppgaver": [c.oppgave(f"{where} generalisering", q, node, 1) for q in gen],
                },
            })

        for q in f.get("fusjon") or []:
            where = f"{fil} fusjon"
            if not c.node(f"{where} {q.get('id')}", q.get("node")):
                continue
            if q.get("del") not in (1, 2):
                c.err(f"{where} {q.get('id')}", "del må vere 1 eller 2")
            asp = q.get("aspekt") or []
            if not asp or any(a not in c.aspekt for a in asp):
                c.err(f"{where} {q.get('id')}", "aspekt må vere ei liste med kjende aspekt-ID-ar")
            o = c.oppgave(where, q, q["node"], q.get("del"))
            o["aspekt"] = asp
            if q.get("del") == 1:
                tal = c.talsvar(f"{where} {o['id']}", q, o)
                if tal:
                    o["tal"] = tal
            if q.get("del") == 2:
                sjekk = q.get("sjekkliste") or []
                if len(sjekk) < 2:
                    c.err(f"{where} {o['id']}", "Del 2-oppgåver treng ei sjekkliste med minst to punkt")
                for p in sjekk:
                    check_text(c.errors, f"{where} {o['id']} sjekkliste", p)
                o["sjekkliste"] = sjekk
            fusjon_ut.append(o)

        for st in f.get("store") or []:
            sid = c.new_id(f"{fil} store", st)
            where = f"{fil} store {sid}"
            if st.get("del") not in (1, 2):
                c.err(where, "del må vere 1 eller 2")
            st_nodar = st.get("nodar") or []
            if not st_nodar:
                c.err(where, "manglar nodar")
            for n in st_nodar:
                c.node(where, n)
            tekst = st.get("tekst") or []
            for seg in tekst:
                check_text(c.errors, f"{where} tekst", seg.get("t"))
                if seg.get("rolle") not in ROLLER:
                    c.err(where, f"ukjend rolle «{seg.get('rolle')}»")
            roller = [seg.get("rolle") for seg in tekst]
            if roller.count("sporsmal") != 1 or "fakta" not in roller or "stoy" not in roller:
                c.err(where, "teksten treng eitt spørsmål, minst eitt faktum og minst éin støydel")
            grep = st.get("grep") or {}
            grep_ut = {}
            for key in ("sporsmal", "greia", "plan"):
                grep_ut[key] = c.alternativ(f"{where} grep {key}", (grep.get(key) or {}).get("alternativ"), "hint")
            svar = st.get("svar") or {}
            check_text(c.errors, f"{where} forklaring", svar.get("forklaring"))
            figur = check_figur(c.errors, where, st.get("figur"))
            store_ut.append({
                "id": sid, "del": st.get("del"), "nodar": st_nodar,
                "tekst": [{"t": seg.get("t"), **({"rolle": seg["rolle"]} if seg.get("rolle") else {})} for seg in tekst],
                **({"figur": figur} if figur else {}),
                "grep": grep_ut,
                "svar": {"alternativ": c.alternativ(f"{where} svar", svar.get("alternativ")),
                         "forklaring": svar.get("forklaring")},
            })

    tema_nodar = [n for n in loeype if nodar[n].get("klynge") == tema]
    # Level 2 nodes ("ekstra") are optional: listed only when the bank has training for them,
    # and then held to the same standard as the core nodes.
    har = {s["node"] for s in sett_ut} | {q["node"] for q in fusjon_ut}
    ekstra = [n for n, nd in nodar.items()
              if nd.get("klynge") == tema and nd.get("nivaa") == 2 and n not in loeype and n in har]
    for n in tema_nodar + ekstra:
        if not any(s["node"] == n for s in sett_ut):
            warnings.append(f"{namn}: noden {n} har ikkje variasjonssett")
        for d in (1, 2):
            if not any(q["node"] == n and q["del"] == d for q in fusjon_ut):
                warnings.append(f"{namn}: noden {n} har ikkje fusjonsoppgåve for Del {d}")
    for a in c.aspekt.values():
        if not any(s["aspekt"] == a["id"] for s in sett_ut):
            warnings.append(f"{namn}: aspektet {a['id']} har ikkje variasjonssett")

    check_shortest_share(c.errors, f"tema {tema}", c.kortast)
    ut = {"id": tema, "nodar": tema_nodar, "ekstra": ekstra, "aspekt": list(c.aspekt.values()),
          "sett": sett_ut, "fusjon": fusjon_ut, "store": store_ut}
    return ut, c.errors, warnings


def build(kart: dict, filer: list[dict]) -> tuple[dict, list[str], list[str]]:
    nodar = {n["id"]: n for n in kart["nodar"]}
    klyngjer = {k["id"]: k for k in kart["klyngjer"]}
    loeype = next(l for l in kart["loeyper"] if l["id"] == LOEYPE)["nodar"]
    errors: list[str] = []
    warnings: list[str] = []
    per_tema: dict[str, list[dict]] = {}
    for f in filer:
        tema = f.get("tema")
        if tema not in klyngjer or tema == FORKUNNSKAP:
            errors.append(f"{f['_fil']}: «{tema}» er ikkje ei klynge i kartet")
            continue
        per_tema.setdefault(tema, []).append(f)

    tema_ut = []
    brukte: set[str] = set()
    # Themes come out in the order of the map, not in file name order.
    for tema in [k for k in klyngjer if k in per_tema]:
        tfiler = per_tema[tema]
        t, e, w = build_tema(nodar, loeype, tema, tfiler)
        t["namn"] = klyngjer[tema]["namn"]
        tema_ut.append(t)
        errors += e
        warnings += w
        brukte |= set(t["nodar"]) | set(t["ekstra"]) | {a["node"] for a in t["aspekt"]} | {n for s in t["store"] for n in s["nodar"]}

    bank = {
        "format": "trening/1",
        "kart": {"kode": kart["kode"], "versjon": kart["versjon"]},
        "tema": tema_ut,
        "nodar": {n: {"namn": nodar[n]["namn"], "tekst_elev": nodar[n].get("tekst_elev")}
                  for n in sorted(brukte) if n in nodar},
    }
    return bank, errors, warnings


def treningsnodar(bank: dict) -> list[str]:
    """Nodes the trainer has steps for: a variation set or a fusion task."""
    ut: set[str] = set()
    for t in bank["tema"]:
        ut |= {s["node"] for s in t["sett"]} | {f["node"] for f in t["fusjon"]}
    return sorted(ut)


def main() -> int:
    kart = json.loads(KART.read_text(encoding="utf-8"))
    bank, errors, warnings = build(kart, load_tema_files(TRENING))
    for w in warnings:
        print(f"Merk: {w}")
    if errors:
        for e in errors:
            print(f"Feil: {e}", file=sys.stderr)
        return 1
    UT.parent.mkdir(parents=True, exist_ok=True)
    UT.write_text(json.dumps(bank, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    # A small list for the map, so it can link a node to the trainer without loading the whole bank.
    NODAR_UT.write_text(json.dumps(treningsnodar(bank), ensure_ascii=False) + "\n", encoding="utf-8")
    n_sett = sum(len(t["sett"]) for t in bank["tema"])
    n_fus = sum(len(t["fusjon"]) for t in bank["tema"])
    n_store = sum(len(t["store"]) for t in bank["tema"])
    print(f"Skreiv {UT.relative_to(ROOT)}: {n_sett} variasjonssett, {n_fus} fusjonsoppgåver, {n_store} store oppgåver.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
