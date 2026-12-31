"""Konsistenztests fuer die Manifeste (nur Standardbibliothek, kein Netz).

Aufruf aus nft/:  python -m unittest discover -s tools -p "test_*.py" -v

Geprueft wird, was kein Build-Skript allein sieht: dass Genesis und P2V dieselbe Quelle fuer
dasselbe Werk verwenden, dass jede reservierte (hold) Quelle existiert und analysiert ist und dass
ein ausgeschlossenes Werk nicht ueber einen anderen Token wieder in die Kollektion gelangt. Dazu kommt die
Auflage, dass Quellen mit C2PA-Herkunftsangabe nur unveraendert uebernommen werden.
"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import preflight as pf  # noqa: E402

ROOT = pf.ROOT


def load(rel: str):
    return json.loads((ROOT / rel).read_text(encoding="utf-8"))


class WaveTwoSources(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.genesis = load("collection.json")["tokens"]
        cls.p2v = load("p2v/collection.json")["tokens"]
        cls.analysis = {a["file"] for a in load("analysis.json")}

    def live(self, tokens):
        return [t for t in tokens if t.get("status") in ("mint", "hold")]

    def source_file(self, tok: dict) -> Path:
        """Wie prepare_assets.py: Werke mit Feld 'original' liegen retuschiert in assets/retouched."""
        folder = "retouched" if "original" in tok else "original"
        return ROOT / "assets" / folder / tok["source"]

    def test_twins_use_the_same_source_file(self):
        by_name = {t["name"]: t for t in self.live(self.genesis)}
        twins = [t for t in self.p2v if t.get("attributes", {}).get("Twin of")]
        self.assertTrue(twins)
        for t in twins:
            twin = by_name.get(t["attributes"]["Twin of"])
            self.assertIsNotNone(twin, f"P2V-Token {t['id']}: Zwilling {t['attributes']['Twin of']!r} fehlt in Genesis")
            self.assertEqual(
                Path(twin["source"]).name,
                Path(t["source"]).name,
                f"{t['name']}: Genesis #{twin['id']} und P2V #{t['id']} zeigen verschiedene Bilder",
            )

    def test_wave_two_tokens_have_existing_analysed_sources(self):
        """Gilt vor und nach der Freigabe: ein Wave-II-Token darf von hold auf mint wechseln."""
        wave2 = [t for t in self.genesis if t.get("wave") == 2 and t.get("status") in ("hold", "mint")]
        self.assertEqual(sorted(t["id"] for t in wave2), [8, 9])
        for t in wave2:
            self.assertTrue(self.source_file(t).is_file(), f"Token {t['id']}: {self.source_file(t)} fehlt")
            self.assertIn(t["source"], self.analysis, f"Token {t['id']}: {t['source']} nicht in analysis.json")

    def test_retouch_steps_are_reproducible_from_an_existing_original(self):
        for t in self.genesis:
            if "retouch" not in t:
                continue
            self.assertIn("original", t, f"{t['name']}: retouch ohne original")
            self.assertTrue((ROOT / "assets" / "original" / t["original"]).is_file(), t["original"])
            self.assertTrue((ROOT / "assets" / "retouched" / t["source"]).is_file(), t["source"])

    def test_excluded_work_does_not_come_back_through_another_token(self):
        excluded = {Path(t["source"]).name for t in self.genesis if t.get("status") == "exclude"}
        self.assertTrue(excluded)
        for tokens in (self.genesis, self.p2v):
            for t in self.live(tokens):
                self.assertNotIn(Path(t["source"]).name, excluded, f"{t['name']} nutzt ein ausgeschlossenes Bild")

    def test_excluded_entries_state_a_reason(self):
        for t in self.genesis:
            if t.get("status") == "exclude":
                self.assertTrue(t.get("reason", "").strip(), f"{t['name']}: reason fehlt")

    def test_prepare_keeps_the_provenance_record_of_ai_sources(self):
        """Canva untersagt, Herkunftsangaben KI-erzeugter Bilder zu entfernen (AI Product Terms 1b).

        Die Operation copy uebernimmt die Datei byteweise. crop und poster kodieren mit Pillow neu und
        lassen den C2PA-Block fallen. Traegt eine Quelle einen, darf das Werk nur per copy aufbereitet werden.
        """
        with_record = []
        for t in self.live(self.genesis):
            if b"c2pa" not in self.source_file(t).read_bytes():
                continue
            with_record.append(t["id"])
            op = t.get("prepare", {"op": "copy"})["op"]
            self.assertEqual(
                op,
                "copy",
                f"Token {t['id']} {t['name']}: Quelle traegt eine C2PA-Herkunftsangabe, Operation {op!r} wuerde sie entfernen",
            )
        self.assertIn(8, with_record, "Token 8: die Quelle sollte eine C2PA-Herkunftsangabe tragen")

    def test_open_items_stay_visible_in_the_manifest(self):
        """Ein Freigabepunkt darf nur durch eine Eintragung im Manifest schliessen, nie durch dieses Werkzeug."""
        for t in self.genesis:
            if t.get("status") == "hold":
                states = {c["state"] for c in t["clearance"]}
                self.assertLessEqual(states, {"open", "done", "accepted"}, t["name"])


if __name__ == "__main__":
    unittest.main()
