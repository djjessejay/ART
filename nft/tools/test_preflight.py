"""Tests fuer tools/preflight.py (nur Standardbibliothek).

Aufruf aus nft/:  python -m unittest discover -s tools -p "test_preflight.py" -v
"""
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import preflight as pf  # noqa: E402

ROOT = pf.ROOT
REAL = "0x" + "ab" * 20
CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"
CID2 = "bafybeihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku"


def write(root: Path, rel: str, data) -> None:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data), encoding="utf-8")


def manifest(fee=REAL, bps=750, tokens=None, name="Blue Dimension P2V", symbol="BDP2V") -> dict:
    return {
        "collection": {"name": name, "symbol": symbol, "fee_recipient": fee, "seller_fee_basis_points": bps},
        "tokens": tokens if tokens is not None else [{"id": i, "name": f"T{i}", "status": "mint"} for i in (1, 2, 3)],
    }


class Scenario(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def p2v(self, m=None, cids=None, key="p2v"):
        write(self.root, pf.COLLECTIONS[key]["manifest"], m or manifest())
        if cids is False:
            (self.root / pf.COLLECTIONS[key]["cids"]).unlink(missing_ok=True)
        else:
            write(self.root, pf.COLLECTIONS[key]["cids"], cids or {pf.COLLECTIONS[key]["asset_key"]: CID, "metadata": CID2})
        return pf.check(key, self.root)

    def blockers(self, rep) -> str:
        return " | ".join(rep.blockers)


class Readiness(Scenario):
    def test_ready_collection_has_full_env_block(self):
        rep = self.p2v()
        self.assertTrue(rep.ready, rep.blockers)
        self.assertEqual(
            rep.env,
            {"NAME": "Blue Dimension P2V", "SYMBOL": "BDP2V", "MAX_SUPPLY": "3", "ROYALTY_RECEIVER": REAL,
             "ROYALTY_BPS": "750", "METADATA_CID": CID2, "MINT_COUNT": "3"},
        )
        block = pf.env_block(rep)
        self.assertIn("export NAME='Blue Dimension P2V'", block)  # shlex-quoted wegen Leerzeichen
        self.assertIn(f"export METADATA_CID={CID2}", block)
        self.assertIn("export OWNER=<setzen", block)

    def test_placeholder_zero_and_garbage_fee_recipient_block(self):
        for fee, text in ((pf.PLACEHOLDER_FEE, "Platzhalter"), (pf.ZERO, "Nulladresse"), ("0x123", "keine Adresse"), ("", "keine Adresse")):
            rep = self.p2v(manifest(fee=fee))
            self.assertFalse(rep.ready, fee)
            self.assertIn(text, self.blockers(rep))
            self.assertNotIn("ROYALTY_RECEIVER", rep.env)

    def test_royalty_above_contract_cap_blocks(self):
        self.assertTrue(self.p2v(manifest(bps=1000)).ready)
        for bad in (1001, -1, "750", True, None):
            rep = self.p2v(manifest(bps=bad))
            self.assertFalse(rep.ready, bad)
            self.assertNotIn("ROYALTY_BPS", rep.env)

    def test_missing_or_malformed_cids_block(self):
        self.assertIn("make pin-p2v", self.blockers(self.p2v(cids=False)))
        rep = self.p2v(cids={"assets": CID})
        self.assertIn("'metadata'", self.blockers(rep))
        rep = self.p2v(cids={"assets": "REPLACE_WITH_ASSETS_CID", "metadata": "Qm123"})
        self.assertEqual(len(rep.blockers), 2)
        self.assertNotIn("METADATA_CID", rep.env)

    def test_genesis_uses_images_key(self):
        rep = self.p2v(cids={"images": CID, "metadata": CID2}, key="genesis")
        self.assertTrue(rep.ready, rep.blockers)
        rep = self.p2v(cids={"assets": CID, "metadata": CID2}, key="genesis")
        self.assertIn("'images'", self.blockers(rep))

    def test_unreadable_manifest_blocks(self):
        (self.root / "p2v").mkdir()
        (self.root / "p2v/collection.json").write_text("{kaputt", encoding="utf-8")
        self.assertIn("nicht lesbar", self.blockers(pf.check("p2v", self.root)))
        self.assertIn("fehlt", self.blockers(pf.check("genesis", self.root)))


class Clearance(Scenario):
    def tokens(self, state, status="mint"):
        return [{"id": 1, "name": "A", "status": status, "clearance": [{"item": "Wappen", "state": state, "accepted_by": "X", "accepted_on": "2026-12-20"}]}]

    def test_open_clearance_blocks(self):
        rep = self.p2v(manifest(tokens=self.tokens("open")))
        self.assertIn("Freigabe offen: Wappen", self.blockers(rep))

    def test_accepted_is_ok_for_p2v_but_not_for_genesis(self):
        self.assertTrue(self.p2v(manifest(tokens=self.tokens("accepted"))).ready)
        rep = self.p2v(manifest(tokens=self.tokens("accepted")), cids={"images": CID, "metadata": CID2}, key="genesis")
        self.assertFalse(rep.ready)  # build_metadata.py kennt nur 'done'

    def test_accepted_is_reported_as_info(self):
        rep = self.p2v(manifest(tokens=self.tokens("accepted")))
        self.assertTrue(any("eigene Verantwortung" in i and "Wappen" in i for i in rep.infos))

    def test_open_clearance_on_hold_token_does_not_block(self):
        tokens = [{"id": 1, "name": "A", "status": "mint"}] + [
            {"id": 2, "name": "B", "status": "hold", "clearance": [{"item": "x", "state": "open"}]}
        ]
        rep = self.p2v(manifest(tokens=tokens))
        self.assertTrue(rep.ready, rep.blockers)
        self.assertEqual(rep.env["MAX_SUPPLY"], "2")
        self.assertEqual(rep.env["MINT_COUNT"], "1")


class TokenIds(Scenario):
    def test_mint_ids_without_prefix_have_no_mint_count(self):
        tokens = [{"id": 1, "name": "A", "status": "mint"}, {"id": 2, "name": "B", "status": "hold"}, {"id": 3, "name": "C", "status": "mint"}]
        rep = self.p2v(manifest(tokens=tokens))
        self.assertTrue(rep.ready, rep.blockers)
        self.assertNotIn("MINT_COUNT", rep.env)
        self.assertNotIn("MINT_TO", rep.open_env)
        self.assertTrue(any("kein Praefix" in w for w in rep.warnings))

    def test_gap_and_duplicates_block(self):
        gap = [{"id": 1, "name": "A", "status": "mint"}, {"id": 3, "name": "C", "status": "mint"}]
        self.assertIn("luckenlos", self.blockers(self.p2v(manifest(tokens=gap))))
        dup = [{"id": 1, "name": "A", "status": "mint"}, {"id": 1, "name": "B", "status": "hold"}]
        self.assertIn("doppelte", self.blockers(self.p2v(manifest(tokens=dup))))
        zero = [{"id": 0, "name": "A", "status": "mint"}]
        self.assertIn("keine gueltige ID", self.blockers(self.p2v(manifest(tokens=zero))))

    def test_excluded_tokens_are_ignored(self):
        tokens = [{"id": 1, "name": "A", "status": "mint"}, {"id": 0, "name": "Banner", "status": "exclude"}]
        rep = self.p2v(manifest(tokens=tokens))
        self.assertTrue(rep.ready, rep.blockers)
        self.assertEqual(rep.env["MAX_SUPPLY"], "1")

    def test_no_tokens_blocks(self):
        self.assertIn("keine Token", self.blockers(self.p2v(manifest(tokens=[]))))


class StaleEnvironment(Scenario):
    """Der Export-Block darf keine veralteten Exporte einer frueheren Kollektion stehen lassen."""

    NO_PREFIX = [
        {"id": 1, "name": "A", "status": "mint"},
        {"id": 2, "name": "B", "status": "hold"},
        {"id": 3, "name": "C", "status": "mint"},
    ]

    def test_block_unsets_what_it_cannot_determine(self):
        rep = self.p2v(manifest(tokens=self.NO_PREFIX))
        block = pf.env_block(rep)
        self.assertIn("unset MINT_COUNT", block)
        self.assertIn("unset MINT_TO", block)
        self.assertNotIn("export MINT_COUNT", block)
        self.assertNotIn("export MINT_TO", block)
        blocked = pf.env_block(self.p2v(manifest(fee=pf.PLACEHOLDER_FEE), cids=False))
        for k in ("METADATA_CID", "ROYALTY_RECEIVER"):
            self.assertIn(f"unset {k}", blocked)
            self.assertNotIn(f"export {k}", blocked)

    @unittest.skipUnless(shutil.which("bash"), "bash fehlt")
    def test_eval_clears_stale_mint_variables(self):
        block = "\n".join(l for l in pf.env_block(self.p2v(manifest(tokens=self.NO_PREFIX))).splitlines() if "<setzen" not in l)
        out = subprocess.run(
            ["bash", "-c", f'export MINT_COUNT=3 MINT_TO=0xold; {block}\necho "[${{MINT_COUNT-}}][${{MINT_TO-}}]"'],
            capture_output=True, text=True, check=True,
        ).stdout.strip()
        self.assertEqual(out, "[][]")


@unittest.skipUnless(shutil.which("bash"), "bash fehlt")
class RunbookSnippets(Scenario):
    """Die forge-Snippets aus DEPLOY.md muessen bei blockiertem Preflight stoppen und alte Exporte ersetzen."""

    STALE = {"NAME": "ALT", "METADATA_CID": "bafyALT", "MINT_COUNT": "3", "MINT_TO": "0xold"}

    def setUp(self):
        super().setUp()
        (self.root / "tools").mkdir()
        shutil.copy(pf.__file__, self.root / "tools" / "preflight.py")
        (self.root / "contracts").mkdir()
        bin_dir = self.root / "bin"
        bin_dir.mkdir()
        self.marker = self.root / "forge-ran.txt"
        forge = bin_dir / "forge"
        forge.write_text(
            '#!/usr/bin/env bash\nprintf "%s|%s|%s|%s" "$NAME" "$METADATA_CID" "${MINT_COUNT-}" "${MINT_TO-}" > "$MARKER"\n',
            encoding="utf-8",
        )
        forge.chmod(forge.stat().st_mode | stat.S_IEXEC)
        self.bin_dir = bin_dir

    def snippets(self) -> list[str]:
        text = (ROOT / "DEPLOY.md").read_text(encoding="utf-8")
        blocks = [textwrap_dedent(b) for b in re.findall(r"```bash\n(.*?)```", text, re.S)]
        found = [b for b in blocks if "preflight.py" in b and "forge script" in b]
        self.assertGreaterEqual(len(found), 2, "Simulation und Mainnet muessen als Snippet dokumentiert sein")
        return found

    def run_snippet(self, snippet: str) -> str | None:
        self.marker.unlink(missing_ok=True)
        env = {**os.environ, **self.STALE, "MARKER": str(self.marker), "PATH": f"{self.bin_dir}:{os.environ['PATH']}"}
        subprocess.run(["bash", "-c", snippet], cwd=self.root, env=env, capture_output=True, text=True)
        return self.marker.read_text(encoding="utf-8") if self.marker.exists() else None

    def test_blocked_preflight_stops_forge(self):
        self.p2v(manifest(fee=pf.PLACEHOLDER_FEE))
        for snippet in self.snippets():
            self.assertIsNone(self.run_snippet(snippet), snippet)

    def test_ready_preflight_replaces_stale_exports(self):
        self.p2v()
        for snippet in self.snippets():
            self.assertEqual(self.run_snippet(snippet), f"Blue Dimension P2V|{CID2}|3|0x...", snippet)

    def test_held_id_never_reaches_forge_with_stale_mint_count(self):
        self.p2v(manifest(tokens=StaleEnvironment.NO_PREFIX))
        for snippet in self.snippets():
            self.assertEqual(self.run_snippet(snippet), f"Blue Dimension P2V|{CID2}||", snippet)

    def test_runbook_never_evals_preflight_unguarded(self):
        text = (ROOT / "DEPLOY.md").read_text(encoding="utf-8")
        self.assertIsNone(re.search(r'eval "\$\(python3[^\n]*--env', text))


def textwrap_dedent(block: str) -> str:
    import textwrap

    return textwrap.dedent(block)


class Cli(Scenario):
    def test_exit_codes_and_env_mode(self):
        rep = pf.check("genesis")  # echtes Repo: Platzhalter-Adresse und fehlende cids.json
        self.assertEqual(pf.main(["genesis", "--env"]), 0 if rep.ready else 1)
        with self.assertRaises(SystemExit):
            pf.main(["all", "--env"])


class RepoConsistency(unittest.TestCase):
    """Die Konstanten duerfen nicht von den Build-Skripten und dem Contract abweichen."""

    def grep(self, rel: str, pattern: str) -> str:
        m = re.search(pattern, (ROOT / rel).read_text(encoding="utf-8"), re.M)
        self.assertIsNotNone(m, f"{pattern} nicht in {rel}")
        return m.group(1)

    def test_placeholder_and_zero_match_build_scripts(self):
        for rel in ("tools/build_metadata.py", "tools/build_p2v.py"):
            self.assertEqual(self.grep(rel, r'^PLACEHOLDER_FEE = "(0x[0-9a-f]{40})"'), pf.PLACEHOLDER_FEE, rel)
            self.assertEqual(self.grep(rel, r'^ZERO = "(0x[0-9a-f]{40})"'), pf.ZERO, rel)

    def test_royalty_cap_matches_contract(self):
        cap = self.grep("contracts/src/BlueDimensionGenesis.sol", r"MAX_ROYALTY_BPS = ([\d_]+);")
        self.assertEqual(int(cap.replace("_", "")), pf.MAX_ROYALTY_BPS)

    def test_clearance_gate_matches_build_scripts(self):
        self.assertIn('c["state"] != "done"', (ROOT / "tools/build_metadata.py").read_text(encoding="utf-8"))
        self.assertIn('not in ("done", "accepted")', (ROOT / "tools/build_p2v.py").read_text(encoding="utf-8"))
        self.assertEqual(pf.COLLECTIONS["genesis"]["ok_states"], {"done"})
        self.assertEqual(pf.COLLECTIONS["p2v"]["ok_states"], {"done", "accepted"})

    def test_deploy_script_reads_exactly_the_exported_variables(self):
        sol = (ROOT / "contracts/script/Deploy.s.sol").read_text(encoding="utf-8")
        read = set(re.findall(r'vm\.env\w+\("([A-Z_]+)"', sol))
        exported = {"OWNER", "NAME", "SYMBOL", "METADATA_CID", "MAX_SUPPLY", "ROYALTY_RECEIVER", "ROYALTY_BPS", "MINT_TO", "MINT_COUNT"}
        self.assertEqual(read, exported)

    def test_manifest_names_are_usable_on_chain(self):
        for key in pf.COLLECTIONS:
            rep = pf.check(key)
            self.assertTrue(rep.name and rep.symbol, key)


if __name__ == "__main__":
    unittest.main()
