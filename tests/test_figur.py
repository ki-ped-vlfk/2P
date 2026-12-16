import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

from figur import FIGURTYPAR, check_figur  # noqa: E402

OK = {"type": "trekant", "alt": "Trekant med grunnlinje 8 cm og høgd 5 cm.", "maal": {"grunnlinje": "8 cm", "hogd": "5 cm"}}


def feil(figur):
    errors = []
    check_figur(errors, "q1", figur)
    return errors


class FigurTest(unittest.TestCase):
    def test_no_figure_is_fine(self):
        errors = []
        self.assertIsNone(check_figur(errors, "q1", None))
        self.assertEqual(errors, [])

    def test_valid_figure_is_returned_clean(self):
        errors = []
        ut = check_figur(errors, "q1", {**OK, "topp": 0.6})
        self.assertEqual(errors, [])
        self.assertEqual(ut, {**OK, "topp": 0.6})

    def test_every_type_accepts_all_its_labels(self):
        for type_, felt in FIGURTYPAR.items():
            self.assertEqual(feil({"type": type_, "alt": "Ein figur med mål på alle sider.", "maal": {f: "x" for f in felt}}), [], type_)

    def test_unknown_type(self):
        self.assertIn("ukjend type", feil({**OK, "type": "sekskant"})[0])

    def test_alt_is_required_and_plain(self):
        self.assertIn("alt", feil({**OK, "alt": ""})[0])
        self.assertIn("LaTeX", feil({**OK, "alt": "Trekant med grunnlinje $8$ cm."})[0])

    def test_label_must_belong_to_type_and_be_plain_and_short(self):
        self.assertIn("finst ikkje for trekant", feil({**OK, "maal": {"radius": "3"}})[0])
        self.assertIn("LaTeX", feil({**OK, "maal": {"hogd": "$5$ cm"}})[0])
        self.assertIn("1 til", feil({**OK, "maal": {"hogd": "fem og ein halv centimeter"}})[0])

    def test_forhold_and_topp_only_where_they_apply(self):
        self.assertIn("forhold", feil({**OK, "forhold": [3, 4]})[0])
        self.assertIn("topp", feil({"type": "sirkel", "alt": "Sirkel med radius 3 cm.", "topp": 0.5})[0])
        self.assertIn("to positive tal", feil({"type": "rektangel", "alt": "Rektangel 3 gonger 4.", "forhold": [3, 0]})[0])
        self.assertEqual(feil({"type": "rektangel", "alt": "Rektangel 3 gonger 4.", "forhold": [3, 4]}), [])

    def test_delelinje_only_on_lform(self):
        self.assertIn("delelinje", feil({**OK, "delelinje": True})[0])
        errors = []
        ut = check_figur(errors, "q1", {"type": "lform", "alt": "L-forma golv delt i to rektangel.", "delelinje": True})
        self.assertEqual(errors, [])
        self.assertIs(ut["delelinje"], True)

    def test_unknown_field(self):
        self.assertIn("ukjent felt", feil({**OK, "farge": "raud"})[0])


if __name__ == "__main__":
    unittest.main()


GRAF = {"type": "graf", "alt": "Grafane til f og g i same koordinatsystem.", "x": [-2, 6, 1], "y": [-4, 10, 2],
        "kurver": [{"namn": "f", "linje": [2, 1]}, {"namn": "g", "parabel": [1, -2, -3]}], "punkt": [[1, 3, "A"]]}


class DataFigurTest(unittest.TestCase):
    def test_valid_data_figures(self):
        for figur in (
            GRAF,
            {"type": "soyle", "alt": "Søylediagram med tre år.", "kategoriar": ["2022", "2023", "2024"], "verdiar": [8, 9, 10], "y": [7, 10, 1]},
            {"type": "soyle", "alt": "Avdrag og renter for fire terminar.", "kategoriar": ["1", "2", "3", "4"],
             "serier": [{"namn": "Avdrag", "verdiar": [5, 5, 5, 5]}, {"namn": "Renter", "verdiar": [2, 1.5, 1, 0.5]}], "y": [0, 8, 2]},
            {"type": "histogram", "alt": "Histogram over høgder i tre klasser.", "klasser": [[150, 160], [160, 180], [180, 190]],
             "hogder": [1, 2.5, 0.5], "y": [0, 3, 0.5], "xnamn": "cm"},
            {"type": "boksplott", "alt": "To boksplott over reisetid.", "x": [0, 40, 5], "xnamn": "minutt",
             "plott": [{"namn": "8A", "fem": [5, 10, 15, 22, 35]}, {"namn": "8B", "fem": [8, 12, 14, 18, 30]}]},
        ):
            self.assertEqual(feil(figur), [], figur["type"])

    def test_bad_data_figures(self):
        self.assertTrue(feil({**GRAF, "x": [6, -2, 1]}))
        self.assertTrue(feil({**GRAF, "y": [0, 100, 1]}))
        self.assertTrue(feil({**GRAF, "kurver": [{"linje": [1, 2], "parabel": [1, 2, 3]}]}))
        self.assertTrue(feil({**GRAF, "kurver": [{"namn": "$f$", "linje": [1, 2]}]}))
        self.assertTrue(feil({**GRAF, "maal": {}}))
        self.assertTrue(feil({"type": "histogram", "alt": "Histogram med hol mellom klassene.", "klasser": [[0, 10], [20, 30]], "hogder": [1, 2], "y": [0, 3, 1]}))
        self.assertTrue(feil({"type": "soyle", "alt": "Søylediagram utan verdiar.", "kategoriar": ["A"], "y": [0, 3, 1]}))
        self.assertTrue(feil({"type": "boksplott", "alt": "Boksplott i feil rekkjefølgje.", "x": [0, 20, 2], "plott": [{"fem": [2, 9, 8, 12, 18]}]}))
        self.assertTrue(feil({"type": "boksplott", "alt": "Boksplott utanfor aksen.", "x": [0, 10, 2], "plott": [{"fem": [2, 5, 8, 12, 18]}]}))
