"""Validate the optional `figur` field of a task. Shared by bygg.py and bygg_trening.py.

The page draws the figure from this description (site/figur.js). Keep FIGURTYPAR in step with that file.
"""
from __future__ import annotations

FIGURTYPAR: dict[str, list[str]] = {
    "trekant": ["grunnlinje", "hogd", "venstre", "hogre"],
    "rettvinkla": ["vassrett", "loddrett", "hypotenus"],
    "rektangel": ["breidd", "hogd"],
    "lform": ["botn", "venstre", "topp", "hogre", "innhakk_breidd", "innhakk_hogd"],
    "sirkel": ["radius", "diameter"],
    "formlike": ["liten_grunnlinje", "liten_venstre", "liten_hogre", "stor_grunnlinje", "stor_venstre", "stor_hogre"],
    "prisme": ["lengd", "breidd", "hogd"],
    "sylinder": ["radius", "diameter", "hogd"],
    "kjegle": ["radius", "hogd", "sidekant"],
    "kule": ["radius", "diameter"],
    "pyramide": ["grunnside", "hogd", "sidekant"],
}
MED_FORHOLD = {"rettvinkla", "rektangel"}
MED_TOPP = {"trekant", "formlike"}
MAKS_MERKE = 14  # characters; longer labels collide in the drawing


# Data figures are drawn to scale from numbers (site/figur.js, DATATYPAR).
DATATYPAR: dict[str, set[str]] = {
    "graf": {"x", "y", "xnamn", "ynamn", "kurver", "punkt"},
    "soyle": {"y", "ynamn", "kategoriar", "verdiar", "serier"},
    "histogram": {"x", "y", "xnamn", "ynamn", "klasser", "hogder"},
    "boksplott": {"x", "xnamn", "plott"},
}
KURVETYPAR = ("linje", "parabel", "eksp", "punkt")
MAKS_KATEGORI = 10
MAKS_AKSENAMN = 20


def _tal(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _talliste(v, n=None) -> bool:
    return isinstance(v, list) and (n is None or len(v) == n) and all(_tal(x) for x in v)


def _akse(errors, where, namn, v) -> bool:
    """An axis is [min, max, step] with at most 20 steps."""
    if not (_talliste(v, 3) and v[0] < v[1] and v[2] > 0 and (v[1] - v[0]) / v[2] <= 20 + 1e-9):
        errors.append(f"{where}: «{namn}» skal vere [min, maks, steg] med høgst 20 steg")
        return False
    return True


def _rein(errors, where, namn, tekst, maks) -> None:
    if not isinstance(tekst, str) or not tekst.strip() or len(tekst) > maks or "$" in tekst or "\\" in tekst:
        errors.append(f"{where}: «{namn}» skal vere rein tekst utan LaTeX, 1 til {maks} teikn")


def check_data_figur(errors: list[str], where: str, figur: dict) -> dict | None:
    type_ = figur["type"]
    for key in figur:
        if key not in DATATYPAR[type_] | {"type", "alt"}:
            errors.append(f"{where}: ukjent felt «{key}» for {type_} (lovlege: {', '.join(sorted(DATATYPAR[type_]))})")
    for key in ("xnamn", "ynamn"):
        if key in figur:
            _rein(errors, where, key, figur[key], MAKS_AKSENAMN)
    if type_ == "graf":
        ok = _akse(errors, where, "x", figur.get("x")) & _akse(errors, where, "y", figur.get("y"))
        kurver = figur.get("kurver") or []
        if not isinstance(kurver, list) or len(kurver) > 3:
            errors.append(f"{where}: «kurver» skal vere ei liste med høgst tre kurver")
            kurver = []
        for i, k in enumerate(kurver):
            w = f"{where} kurve {i + 1}"
            typar = [t for t in KURVETYPAR if t in (k or {})]
            if not isinstance(k, dict) or len(typar) != 1:
                errors.append(f"{w}: skal ha nøyaktig éin av {', '.join(KURVETYPAR)}")
                continue
            t = typar[0]
            n = {"linje": 2, "parabel": 3, "eksp": 2}.get(t)
            if t == "punkt":
                if not (isinstance(k[t], list) and len(k[t]) >= 2 and all(_talliste(p, 2) for p in k[t])):
                    errors.append(f"{w}: «punkt» skal vere minst to punkt [x, y]")
            elif not _talliste(k[t], n):
                errors.append(f"{w}: «{t}» skal vere {n} tal")
            for key in k:
                if key not in (t, "namn"):
                    errors.append(f"{w}: ukjent felt «{key}»")
            if "namn" in k:
                _rein(errors, w, "namn", k["namn"], 6)
        for i, p in enumerate(figur.get("punkt") or []):
            if not (isinstance(p, list) and len(p) in (2, 3) and _talliste(p[:2])):
                errors.append(f"{where}: punkt {i + 1} skal vere [x, y] eller [x, y, namn]")
            elif len(p) == 3:
                _rein(errors, where, f"punkt {i + 1}", p[2], 6)
            elif ok and not (figur["x"][0] <= p[0] <= figur["x"][1] and figur["y"][0] <= p[1] <= figur["y"][1]):
                errors.append(f"{where}: punkt {i + 1} ligg utanfor aksane")
    elif type_ == "soyle":
        _akse(errors, where, "y", figur.get("y"))
        kat = figur.get("kategoriar")
        if not (isinstance(kat, list) and 1 <= len(kat) <= 8):
            errors.append(f"{where}: «kategoriar» skal vere 1 til 8 namn")
            return None
        for k in kat:
            _rein(errors, where, "kategoriar", k, MAKS_KATEGORI)
        if ("verdiar" in figur) == ("serier" in figur):
            errors.append(f"{where}: skriv anten «verdiar» (éin serie) eller «serier» (stabla)")
        serier = figur.get("serier") or [{"verdiar": figur.get("verdiar")}]
        if len(serier) > 3:
            errors.append(f"{where}: høgst tre serier")
        for j, se in enumerate(serier):
            if not _talliste(se.get("verdiar"), len(kat)):
                errors.append(f"{where}: serie {j + 1} treng eitt tal per kategori")
            if "serier" in figur:
                _rein(errors, where, f"serie {j + 1} namn", se.get("namn"), 12)
    elif type_ == "histogram":
        _akse(errors, where, "y", figur.get("y"))
        if "x" in figur:
            _akse(errors, where, "x", figur["x"])
        kl = figur.get("klasser")
        if not (isinstance(kl, list) and kl and all(_talliste(k, 2) and k[0] < k[1] for k in kl)):
            errors.append(f"{where}: «klasser» skal vere intervall [frå, til]")
        elif any(a[1] != b[0] for a, b in zip(kl, kl[1:])):
            errors.append(f"{where}: klassene i eit histogram skal liggje kant i kant")
        elif not _talliste(figur.get("hogder"), len(kl)):
            errors.append(f"{where}: «hogder» treng eitt tal per klasse")
    elif type_ == "boksplott":
        ok = _akse(errors, where, "x", figur.get("x"))
        plott = figur.get("plott")
        if not (isinstance(plott, list) and 1 <= len(plott) <= 3):
            errors.append(f"{where}: «plott» skal vere 1 til 3 boksplott")
            return None
        for j, p in enumerate(plott):
            fem = p.get("fem") if isinstance(p, dict) else None
            if not (_talliste(fem, 5) and all(a <= b for a, b in zip(fem, fem[1:]))):
                errors.append(f"{where}: plott {j + 1} treng «fem»: [minst, Q1, median, Q3, størst] i stigande rekkjefølgje")
            elif ok and not (figur["x"][0] <= fem[0] and fem[4] <= figur["x"][1]):
                errors.append(f"{where}: plott {j + 1} går utanfor x-aksen")
            if len(plott) > 1 or "namn" in p:
                _rein(errors, where, f"plott {j + 1} namn", p.get("namn"), MAKS_KATEGORI)
        if "xnamn" in figur:
            _rein(errors, where, "xnamn", figur["xnamn"], MAKS_AKSENAMN)
    return dict(figur)


def check_figur(errors: list[str], where: str, figur) -> dict | None:
    """Append errors for a bad figure and return the cleaned figure (or None when the task has none)."""
    if figur is None:
        return None
    where = f"{where} figur"
    if not isinstance(figur, dict):
        errors.append(f"{where}: skal vere ei liste med felt (type, alt, maal)")
        return None
    type_ = figur.get("type")
    if type_ in DATATYPAR:
        alt = figur.get("alt")
        if not isinstance(alt, str) or len(alt.strip()) < 10 or "$" in alt:
            errors.append(f"{where}: treng «alt», ei setning i rein tekst som skildrar figuren og tala i han")
        return check_data_figur(errors, where, figur)
    if type_ not in FIGURTYPAR:
        errors.append(f"{where}: ukjend type «{type_}» (lovlege: {', '.join([*FIGURTYPAR, *DATATYPAR])})")
        return None
    alt = figur.get("alt")
    if not isinstance(alt, str) or len(alt.strip()) < 10:
        errors.append(f"{where}: treng «alt», ei setning som skildrar figuren for dei som ikkje ser han")
    elif "$" in alt:
        errors.append(f"{where}: «alt» skal vere rein tekst utan LaTeX")
    for key in figur:
        if key not in {"type", "alt", "maal", "forhold", "topp", "delelinje"}:
            errors.append(f"{where}: ukjent felt «{key}»")
    maal = figur.get("maal") or {}
    if not isinstance(maal, dict):
        errors.append(f"{where}: «maal» skal vere namn og etikett, t.d. grunnlinje: \"8 cm\"")
        maal = {}
    ut_maal = {}
    for key, tekst in maal.items():
        if key not in FIGURTYPAR[type_]:
            errors.append(f"{where}: «{key}» finst ikkje for {type_} (lovlege: {', '.join(FIGURTYPAR[type_])})")
            continue
        tekst = str(tekst).strip()
        if not tekst or len(tekst) > MAKS_MERKE:
            errors.append(f"{where}: etiketten «{key}» skal ha 1 til {MAKS_MERKE} teikn")
        if "$" in tekst or "\\" in tekst:
            errors.append(f"{where}: etiketten «{key}» skal vere rein tekst utan LaTeX (t.d. \"8 cm\" eller \"x\")")
        ut_maal[key] = tekst
    ut = {"type": type_, "alt": alt, "maal": ut_maal}
    if "forhold" in figur:
        f = figur["forhold"]
        ok = isinstance(f, list) and len(f) == 2 and all(isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0 for v in f)
        if type_ not in MED_FORHOLD:
            errors.append(f"{where}: «forhold» gjeld berre {', '.join(sorted(MED_FORHOLD))}")
        elif not ok:
            errors.append(f"{where}: «forhold» skal vere to positive tal, [breidd, høgd]")
        else:
            ut["forhold"] = f
    if "topp" in figur:
        t = figur["topp"]
        ok = isinstance(t, (int, float)) and not isinstance(t, bool) and 0 <= t <= 1
        if type_ not in MED_TOPP:
            errors.append(f"{where}: «topp» gjeld berre {', '.join(sorted(MED_TOPP))}")
        elif not ok:
            errors.append(f"{where}: «topp» skal vere eit tal frå 0 til 1")
        else:
            ut["topp"] = t
    if "delelinje" in figur:
        if type_ != "lform":
            errors.append(f"{where}: «delelinje» gjeld berre lform")
        elif not isinstance(figur["delelinje"], bool):
            errors.append(f"{where}: «delelinje» skal vere true eller false")
        elif figur["delelinje"]:
            ut["delelinje"] = True
    return ut
