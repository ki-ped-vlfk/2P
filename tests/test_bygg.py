import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import bygg  # noqa: E402

KART = json.loads((ROOT / "data" / "2P.json").read_text(encoding="utf-8"))
FILER = bygg.load_tema_files(ROOT / "sporsmal")


class TestBygg(unittest.TestCase):
    def test_bank_builds_without_errors(self):
        bank, errors, _ = bygg.build(KART, FILER)
        self.assertEqual(errors, [])
        self.assertGreaterEqual(len(bank["sporsmal"]), 30)

    def test_every_path_node_in_a_tema_has_a_question(self):
        bank, _, warnings = bygg.build(KART, FILER)
        self.assertEqual(warnings, [])

    def test_concept_map_data(self):
        d = bygg.omgrepskart(KART)
        self.assertEqual(set(d["KL"]), {k["id"] for k in KART["klyngjer"]})
        for id_, n in d["N"].items():
            self.assertNotIn("/", id_)
            self.assertIn(n[1], d["KL"])
        for fra, til, slag in d["K"]:
            self.assertIn(fra, d["N"])
            self.assertIn(til, d["N"])
            self.assertIn(slag, ("b", "f"))
        par = [tuple(sorted(k[:2])) for k in d["K"] if k[2] == "f"]
        self.assertEqual(len(par), len(set(par)))
        self.assertTrue(set(d["L"]) <= set(d["N"]))

    def test_map_covers_the_whole_core_path(self):
        bank, _, _ = bygg.build(KART, FILER)
        loeype = next(l for l in KART["loeyper"] if l["id"] == bygg.LOEYPE)["nodar"]
        i_kartet = [n for g in bank["kartgrupper"] for k in g["klyngjer"] for n in k["nodar"]]
        self.assertEqual(sorted(i_kartet), sorted(loeype))
        self.assertEqual(bank["kart"]["kode"], "2P")
        for n in i_kartet:
            self.assertIn(n, bank["nodar"])

    def test_unknown_node_is_an_error(self):
        filer = copy.deepcopy(FILER)
        filer[0]["sporsmal"][0]["node"] = "2P/finst-ikkje"
        _, errors, _ = bygg.build(KART, filer)
        self.assertTrue(any("finst ikkje" in e for e in errors))

    def test_wrong_alternative_needs_misconception(self):
        filer = copy.deepcopy(FILER)
        alt = next(a for a in filer[0]["sporsmal"][0]["alternativ"] if not a.get("rett"))
        del alt["misoppfatning"]
        _, errors, _ = bygg.build(KART, filer)
        self.assertTrue(any("misoppfatning" in e for e in errors))

    def test_exactly_one_correct(self):
        filer = copy.deepcopy(FILER)
        for a in filer[0]["sporsmal"][0]["alternativ"]:
            a["rett"] = True
        _, errors, _ = bygg.build(KART, filer)
        self.assertTrue(any("nøyaktig eitt" in e for e in errors))

    def test_longest_alternative_must_be_a_distractor(self):
        errors = []
        bygg.check_longest(errors, "x", [
            {"tekst": "Fordi renta blir rekna av ein større saldo kvart år", "rett": True},
            {"tekst": "Fordi renta aukar", "misoppfatning": "m"},
        ])
        self.assertTrue(any("mest tekst" in e for e in errors))

    def test_correct_alternative_must_not_be_clearly_shortest(self):
        errors = []
        bygg.check_longest(errors, "x", [
            {"tekst": "Søylediagram", "rett": True},
            {"tekst": "Linjediagram med transportmiddel langs aksen", "misoppfatning": "m"},
            {"tekst": "Sektordiagram med ein del per transportmiddel", "misoppfatning": "m"},
        ])
        self.assertTrue(any("tydeleg kortast" in e for e in errors))

    def test_correct_alternative_must_not_be_shortest_too_often(self):
        errors = []
        bygg.check_shortest_share(errors, "tema x", [True] * 5 + [False] * 5)
        self.assertTrue(any("kortast i 5 av 10" in e for e in errors))
        errors = []
        bygg.check_shortest_share(errors, "tema x", [True] * 4 + [False] * 6)
        self.assertEqual(errors, [])

    def test_longest_rule_ignores_latex_markup_and_pure_numbers(self):
        errors = []
        bygg.check_longest(errors, "x", [
            {"tekst": "$\\frac{1}{2}$ av elevane", "rett": True},
            {"tekst": "Halvparten av alle", "misoppfatning": "m"},
        ])
        bygg.check_longest(errors, "x", [
            {"tekst": "$12\\,500$ kr", "rett": True},
            {"tekst": "$900$ kr", "misoppfatning": "m"},
        ])
        self.assertEqual(errors, [])

    def test_unbalanced_dollars(self):
        filer = copy.deepcopy(FILER)
        filer[0]["sporsmal"][0]["stamme"] = "Kva er $5\\,\\% ?"
        _, errors, _ = bygg.build(KART, filer)
        self.assertTrue(any("ujamt" in e for e in errors))


if __name__ == "__main__":
    unittest.main()
