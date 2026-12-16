import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import bygg  # noqa: E402
import bygg_trening  # noqa: E402

KART = json.loads((ROOT / "data" / "2P.json").read_text(encoding="utf-8"))
FILER = bygg.load_tema_files(ROOT / "trening")


def fil(namn):
    return next(f for f in FILER if f["_fil"] == namn)


class TestByggTrening(unittest.TestCase):
    def test_bank_builds_without_errors_or_gaps(self):
        bank, errors, warnings = bygg_trening.build(KART, FILER)
        self.assertEqual(errors, [])
        self.assertEqual(warnings, [])
        tema = bank["tema"][0]
        self.assertEqual(tema["id"], "prosent")
        self.assertGreaterEqual(len(tema["sett"]), 13)

    def test_the_node_list_for_the_map_holds_every_node_with_steps(self):
        bank, _, _ = bygg_trening.build(KART, FILER)
        nodar = bygg_trening.treningsnodar(bank)
        self.assertEqual(nodar, sorted(set(nodar)))
        for tema in bank["tema"]:
            for n in tema["nodar"]:
                self.assertIn(n, nodar)

    def test_every_task_is_marked_with_node_and_del(self):
        bank, _, _ = bygg_trening.build(KART, FILER)
        for tema in bank["tema"]:
            oppg = [q for s in tema["sett"] for q in [*s["kontrast"]["par"], *s["generalisering"]["oppgaver"]]]
            for q in [*oppg, *tema["fusjon"]]:
                self.assertIn(q["node"], bank["nodar"])
                self.assertIn(q["del"], (1, 2))
            for s in tema["store"]:
                self.assertIn(s["del"], (1, 2))
                self.assertTrue(s["nodar"])

    def test_aspect_texts_match_the_question_bank(self):
        # Where the mapper already names an aspect for a node, the trainer uses the same wording.
        kartleggar = {q["kritisk_aspekt"] for f in bygg.load_tema_files(ROOT / "sporsmal") for q in f["sporsmal"]}
        tekstar = {a["tekst"] for a in fil("prosent-aspekt.yaml")["aspekt"]}
        self.assertGreaterEqual(len(tekstar & kartleggar), 12)

    def test_level_2_nodes_with_training_are_listed_as_ekstra(self):
        filer = copy.deepcopy(FILER)
        fil_ = next(f for f in filer if f["_fil"] == "statistikk-del1.yaml")
        q = copy.deepcopy(fil_["fusjon"][0])
        q["id"], q["node"] = "f-test-ekstra", "2P/boksplott"
        fil_["fusjon"].append(q)
        bank, errors, warnings = bygg_trening.build(KART, filer)
        self.assertEqual(errors, [])
        tema = next(t for t in bank["tema"] if t["id"] == "statistikk")
        self.assertEqual(tema["ekstra"], ["2P/boksplott"])
        self.assertNotIn("2P/boksplott", tema["nodar"])
        self.assertIn("2P/boksplott", bank["nodar"])
        # Same standard as the core nodes: the missing variation set and Del 2 task are flagged.
        self.assertTrue(any("2P/boksplott" in w for w in warnings))

    def test_contrast_needs_exactly_two_tasks(self):
        filer = copy.deepcopy(FILER)
        fil_ = next(f for f in filer if f["_fil"] == "prosent-endring.yaml")
        fil_["sett"][0]["kontrast"]["par"].pop()
        _, errors, _ = bygg_trening.build(KART, filer)
        self.assertTrue(any("nøyaktig to" in e for e in errors))

    def test_del_2_fusion_needs_a_checklist(self):
        filer = copy.deepcopy(FILER)
        fil_ = next(f for f in filer if f["_fil"] == "prosent-endring.yaml")
        del next(q for q in fil_["fusjon"] if q["del"] == 2)["sjekkliste"]
        _, errors, _ = bygg_trening.build(KART, filer)
        self.assertTrue(any("sjekkliste" in e for e in errors))

    def test_unknown_aspect_on_a_wrong_answer_is_an_error(self):
        filer = copy.deepcopy(FILER)
        fil_ = next(f for f in filer if f["_fil"] == "prosent-endring.yaml")
        fil_["fusjon"][0]["alternativ"][1]["aspekt"] = "finst-ikkje"
        _, errors, _ = bygg_trening.build(KART, filer)
        self.assertTrue(any("finst ikkje" in e for e in errors))

    def test_large_task_needs_question_fact_and_noise(self):
        filer = copy.deepcopy(FILER)
        fil_ = next(f for f in filer if f["_fil"] == "prosent-endring.yaml")
        fil_["store"][0]["tekst"] = [s for s in fil_["store"][0]["tekst"] if s.get("rolle") != "stoy"]
        _, errors, _ = bygg_trening.build(KART, filer)
        self.assertTrue(any("støydel" in e for e in errors))

    def test_duplicate_task_id_is_an_error(self):
        filer = copy.deepcopy(FILER)
        fil_ = next(f for f in filer if f["_fil"] == "prosent-endring.yaml")
        fil_["fusjon"][1]["id"] = fil_["fusjon"][0]["id"]
        _, errors, _ = bygg_trening.build(KART, filer)
        self.assertTrue(any("brukt før" in e for e in errors))


if __name__ == "__main__":
    unittest.main()


class TestTalsvar(unittest.TestCase):
    def test_several_fields_map_wrong_alternatives(self):
        felt = [{"verdi": 5.0}, {"verdi": 25.0}]
        alt = [
            {"tekst": "$5$ prosentpoeng og $25\\,\\%$", "rett": True},
            {"tekst": "$5$ prosentpoeng og $5\\,\\%$"},
            {"tekst": "Areal $12\\ \\text{cm}^2$"},
        ]
        self.assertEqual(bygg_trening.feil_fleire(felt, alt), [{"verdiar": [5.0, 5.0], "alt": 1}])
        self.assertEqual(bygg_trening.tal_i_tekst("Areal $34\\ \\text{m}^2$, omkrets `30`"), [34.0, 30.0])
        self.assertEqual(bygg_trening.feil_fleire([{"verdi": 6.0}, {"verdi": 25.0}], alt), [])

    def test_reads_numbers_with_units(self):
        les = bygg_trening.les_talsvar
        self.assertEqual(les("$36\\,300$ kr"), ("", 36300.0, 0, "kr"))
        self.assertEqual(les("$2{,}7$ timar"), ("", 2.7, 1, "timar"))
        self.assertEqual(les("$x = 4$"), ("$x =$", 4.0, 0, ""))
        self.assertEqual(les("$64\\pi\\ \\text{m}^2$"), ("", 64.0, 0, "$\\pi\\ \\text{m}^2$"))
        self.assertEqual(les("$50\\,\\%$"), ("", 50.0, 0, "$\\%$"))
        self.assertEqual(les("2024"), ("", 2024.0, 0, ""))

    def test_text_and_expressions_are_not_numbers(self):
        les = bygg_trening.les_talsvar
        for t in ("$x \\le 3$", "$V(x) = 10\\,000 \\cdot 0{,}8^x$", "Mia, med $1210$ kr", "$\\frac{20}{3}$ cm", "$(3, 5)$"):
            self.assertIsNone(les(t), t)

    def test_needs_same_unit_in_every_alternative(self):
        alt = [{"tekst": "$3$ km", "rett": True}, {"tekst": "$300$ m"}, {"tekst": "$30$ km"}]
        self.assertIsNone(bygg_trening.talsvar(alt))
        alt[1]["tekst"] = "$300$ km"
        tal = bygg_trening.talsvar(alt)
        self.assertEqual(tal["felt"][0]["verdi"], 3.0)
        self.assertEqual([f["alt"] for f in tal["feil"]], [1, 2])
