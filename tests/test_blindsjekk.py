import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import blindsjekk  # noqa: E402

TASKS = blindsjekk.collect()


class TestBlindsjekk(unittest.TestCase):
    def test_keys_are_unique(self):
        keys = [t["key"] for t in TASKS]
        self.assertEqual(len(keys), len(set(keys)))

    def test_export_has_no_answer_key(self):
        for t in TASKS:
            self.assertEqual(set(t["oppgave"]) - {"key", "stamme", "tekst", "leietekst", "tabell", "figur", "kode", "alternativ"}, set())
            for tekst in t["oppgave"]["alternativ"].values():
                self.assertIsInstance(tekst, str)

    def test_correct_answer_is_not_always_first(self):
        self.assertGreater(len({t["fasit"] for t in TASKS}), 1)

    def test_export_is_stable(self):
        self.assertEqual([t["fasit"] for t in TASKS], [t["fasit"] for t in blindsjekk.collect()])

    def test_large_tasks_carry_their_text(self):
        store = [t for t in TASKS if "/store/" in t["key"]]
        self.assertTrue(store)
        for t in store:
            self.assertIn("tekst", t["oppgave"])

    def test_compare_finds_mismatch_and_missing(self):
        answers = {t["key"]: t["fasit"] for t in TASKS}
        self.assertEqual(blindsjekk.compare(TASKS, answers), ([], []))
        first, second = TASKS[0], TASKS[1]
        answers[first["key"]] = next(b for b in first["oppgave"]["alternativ"] if b != first["fasit"])
        del answers[second["key"]]
        mismatches, missing = blindsjekk.compare(TASKS, answers)
        self.assertEqual([m["key"] for m in mismatches], [first["key"]])
        self.assertEqual(missing, [second["key"]])

    def test_tema_filter(self):
        self.assertTrue(all(t["tema"] == "prosent" for t in blindsjekk.collect(tema="prosent")))


if __name__ == "__main__":
    unittest.main()
