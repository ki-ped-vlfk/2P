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


def check_figur(errors: list[str], where: str, figur) -> dict | None:
    """Append errors for a bad figure and return the cleaned figure (or None when the task has none)."""
    if figur is None:
        return None
    where = f"{where} figur"
    if not isinstance(figur, dict):
        errors.append(f"{where}: skal vere ei liste med felt (type, alt, maal)")
        return None
    type_ = figur.get("type")
    if type_ not in FIGURTYPAR:
        errors.append(f"{where}: ukjend type «{type_}» (lovlege: {', '.join(FIGURTYPAR)})")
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
