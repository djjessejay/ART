"""Tests fuer tools/verify_deploy.py (nur Standardbibliothek, kein Netz, kein Foundry).

Aufruf aus nft/:  python -m unittest discover -s tools -p "test_*.py" -v

Die Kette wird durch FakeChain nachgebildet. Fuer CastChain steht ein `cast`-Ersatz bereit, der die
echten Ausgabeformate von cast 1.5 liefert (JSON-Liste, Revert mit Selector, Verbindungsfehler mit URL).
Den Lauf gegen eine echte EVM macht tools/e2e_local.sh (CI-Job `contracts`).
"""
import contextlib
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import preflight as pf  # noqa: E402
import verify_deploy as v  # noqa: E402
from test_preflight import CID, CID2, REAL, Scenario, manifest  # noqa: E402

ROOT = pf.ROOT
ADDR = "0x" + "c0" * 20
OWNER = "0x" + "01" * 20
HOLDER = "0x" + "02" * 20
OTHER = "0x" + "03" * 20


class FakeChain:
    """Bildet BlueDimensionGenesis nach. Jedes Feld laesst sich pro Test aendern."""

    def __init__(self, n: int = 3, base_cid: str = CID2, **over):
        self.s = {
            "chain_id": 31337, "code": "0x6080", "name": "Blue Dimension P2V", "symbol": "BDP2V",
            "MAX_SUPPLY": n, "MAX_ROYALTY_BPS": 1000, "receiver": REAL.upper().replace("0X", "0x"), "bps": 750,
            "contractURI": f"ipfs://{base_cid}/collection.json", "owners": {i: HOLDER for i in range(1, n + 1)},
            "totalSupply": n, "owner": OWNER, "pendingOwner": pf.ZERO, "frozen": False,
            "uri": lambda i: f"ipfs://{base_cid}/metadata/{i}.json", "interfaces": set(v.INTERFACES.values()),
            "revert": set(), "rpc_fail": set(),
        }
        self.s.update(over)
        self.calls: list[str] = []

    def chain_id(self) -> int:
        return self.s["chain_id"]

    def code(self, address: str) -> str:
        return self.s["code"]

    def call(self, address: str, sig: str, *args: str) -> list:
        s, fn = self.s, sig.split("(")[0]
        self.calls.append(f"{fn}{args}")
        if fn in s["rpc_fail"] or f"{fn}{args}" in s["rpc_fail"]:
            raise v.RpcError("Verbindung abgebrochen")
        if fn in s["revert"]:
            raise v.Reverted("0xdeadbeef")
        if fn in ("name", "symbol", "MAX_SUPPLY", "MAX_ROYALTY_BPS", "contractURI", "totalSupply", "owner", "pendingOwner"):
            return [s[fn]]
        if fn == "metadataFrozen":
            return [s["frozen"]]
        if fn == "supportsInterface":
            return [args[0] in s["interfaces"]]
        if fn == "royaltyInfo":
            return [s["receiver"], s["bps"]]
        if fn == "ownerOf":
            tid = int(args[0])
            if tid not in s["owners"]:
                raise v.Reverted(v.NONEXISTENT_TOKEN)
            return [s["owners"][tid]]
        if fn == "tokenURI":
            return [s["uri"](int(args[0]))]
        raise AssertionError(f"unerwarteter Aufruf {sig}")


def labels(checks, status) -> list[str]:
    return [c.label for c in checks if c.status == status]


class Verify(Scenario):
    def run_verify(self, chain=None, m=None, **kw):
        rep = self.p2v(m)
        self.assertTrue(rep.ready, rep.blockers)
        return v.verify(rep, chain or FakeChain(), ADDR, chain_id=kw.pop("chain_id", 31337), **kw)

    def test_matching_deployment_has_no_failure(self):
        checks = self.run_verify()
        self.assertEqual(labels(checks, "FAIL"), [])
        self.assertIn("reservierte IDs (hold) sind ungemintet", labels(checks, "ok"))

    def test_royalty_address_compares_case_insensitively(self):
        self.assertEqual(labels(self.run_verify(FakeChain(receiver=REAL.upper().replace("0X", "0x"))), "FAIL"), [])

    def test_identity_and_royalty_mismatches_fail(self):
        for field, value, label in [
            ("name", "Blue Dimension Genesis", "name()"),
            ("symbol", "BDG", "symbol()"),
            ("MAX_SUPPLY", 9, "MAX_SUPPLY()"),
            ("MAX_ROYALTY_BPS", 2000, "MAX_ROYALTY_BPS()"),
            ("receiver", OTHER, "Royalty-Empfaenger"),
            ("bps", 500, "Royalty-Satz (bps)"),
            ("contractURI", f"ipfs://{CID}/collection.json", "contractURI()"),
            ("interfaces", {"0x80ac58cd"}, "ERC-165 ERC-2981"),
            ("chain_id", 8453, "Chain-ID"),
        ]:
            with self.subTest(field=field):
                self.assertIn(label, labels(self.run_verify(FakeChain(**{field: value})), "FAIL"))

    def test_reserved_id_that_got_minted_fails(self):
        m = manifest(tokens=[{"id": 1, "name": "A", "status": "mint"}, {"id": 2, "name": "B", "status": "mint"},
                             {"id": 3, "name": "C", "status": "hold"}])
        chain = FakeChain(3, owners={1: HOLDER, 2: HOLDER, 3: HOLDER})
        checks = self.run_verify(chain, m)
        bad = [c for c in checks if c.status == "FAIL"]
        self.assertEqual([c.label for c in bad], ["reservierte IDs (hold) sind ungemintet"])
        self.assertIn("[3]", bad[0].detail)
        chain = FakeChain(3, owners={1: HOLDER, 2: HOLDER}, totalSupply=2)
        self.assertEqual(labels(self.run_verify(chain, m), "FAIL"), [])

    def test_total_supply_must_match_minted_ids(self):
        self.assertIn("totalSupply() = Zahl der geminteten IDs", labels(self.run_verify(FakeChain(totalSupply=2)), "FAIL"))

    def test_token_uri_must_point_to_cid_from_cids_json(self):
        stale = FakeChain(uri=lambda i: f"ipfs://{CID}/metadata/{i}.json")
        bad = [c for c in self.run_verify(stale) if c.status == "FAIL"]
        self.assertEqual([c.label for c in bad], ["tokenURI zeigt auf die CID aus cids.json"])
        wrong_name = FakeChain(uri=lambda i: f"ipfs://{CID2}/metadata/{i}")
        self.assertIn("tokenURI zeigt auf die CID aus cids.json", labels(self.run_verify(wrong_name), "FAIL"))

    def test_address_without_code_stops_early(self):
        chain = FakeChain(code="0x")
        checks = self.run_verify(chain)
        self.assertEqual(labels(checks, "FAIL"), ["Code an der Adresse"])
        self.assertEqual(chain.calls, [])

    def test_contract_revert_is_a_failed_check_not_a_crash(self):
        checks = self.run_verify(FakeChain(revert={"name", "royaltyInfo", "totalSupply"}))
        failed = labels(checks, "FAIL")
        for label in ("name()", "royaltyInfo", "totalSupply()"):
            self.assertIn(label, failed)

    def test_unexpected_revert_on_owner_of_is_not_read_as_unminted(self):
        chain = FakeChain(revert={"ownerOf"})
        failed = labels(self.run_verify(chain), "FAIL")
        self.assertTrue(any(l.startswith("ownerOf(") for l in failed), failed)

    def test_rpc_error_aborts_instead_of_counting_as_unminted(self):
        for broken in ("ownerOf", "ownerOf('2',)", "tokenURI", "totalSupply"):
            with self.subTest(broken=broken):
                with self.assertRaises(v.RpcError):
                    self.run_verify(FakeChain(rpc_fail={broken}))

    def test_minted_modes(self):
        partial = FakeChain(3, owners={1: HOLDER, 2: HOLDER}, totalSupply=2)
        self.assertEqual(labels(self.run_verify(partial), "FAIL"), [])  # any: Teilmenge der mintbaren IDs
        self.assertEqual(labels(self.run_verify(partial, minted="1-2"), "FAIL"), [])
        self.assertEqual(labels(self.run_verify(partial, minted="1,2"), "FAIL"), [])
        for spec in ("all", "none", "1-3", "1"):
            with self.subTest(spec=spec):
                self.assertIn("gemintete IDs wie erwartet", labels(self.run_verify(partial, minted=spec), "FAIL"))
        self.assertEqual(labels(self.run_verify(FakeChain(3), minted="all"), "FAIL"), [])
        empty = FakeChain(3, owners={}, totalSupply=0)
        self.assertEqual(labels(self.run_verify(empty, minted="none"), "FAIL"), [])
        self.assertIn("gemintete IDs wie erwartet", labels(self.run_verify(empty, minted="all"), "FAIL"))

    def test_holder_owner_and_freeze_expectations(self):
        chain = FakeChain(owners={1: HOLDER, 2: HOLDER, 3: OTHER})
        bad = [c for c in self.run_verify(chain, holder=HOLDER) if c.status == "FAIL"]
        self.assertEqual([c.label for c in bad], ["Halter der geminteten Token"])
        self.assertIn("[3]", bad[0].detail)
        self.assertEqual(labels(self.run_verify(holder=HOLDER), "FAIL"), [])
        self.assertIn("owner()", labels(self.run_verify(expect_owner=OTHER), "FAIL"))
        self.assertEqual(labels(self.run_verify(expect_owner=OWNER.upper().replace("0X", "0x")), "FAIL"), [])
        self.assertIn("metadataFrozen()", labels(self.run_verify(expect_frozen=True), "FAIL"))
        self.assertIn("metadataFrozen()", labels(self.run_verify(FakeChain(frozen=True), expect_frozen=False), "FAIL"))
        self.assertEqual(labels(self.run_verify(FakeChain(frozen=True), expect_frozen=True), "FAIL"), [])

    def test_pending_owner_is_reported_not_failed(self):
        infos = [c for c in self.run_verify(FakeChain(pendingOwner=OTHER)) if c.status == "info"]
        self.assertTrue(any(c.label == "pendingOwner() offen" and OTHER in c.detail for c in infos))

    def test_genesis_reserved_ids_from_real_manifest(self):
        rep = pf.check("genesis", ROOT)  # echte Manifeste: Platzhalter blockiert, mint/hold sind trotzdem gelesen
        self.assertEqual((rep.mint, rep.hold), (list(range(1, 8)), [8, 9]))


class ParseIds(unittest.TestCase):
    def test_valid(self):
        self.assertEqual(v.parse_ids("1-3,9", 12), [1, 2, 3, 9])
        self.assertEqual(v.parse_ids(" 5 ", 12), [5])
        self.assertEqual(v.parse_ids("3,3,2", 12), [2, 3])

    def test_invalid(self):
        for spec in ("", "a", "3-1", "0", "13", "1-13", "1,,2", "-2"):
            with self.subTest(spec=spec):
                with self.assertRaises(ValueError):
                    v.parse_ids(spec, 12)


class Cli(Scenario):
    def run_main(self, *argv, chain=None, env=None):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err), \
                mock.patch.dict(os.environ, env or {}, clear=False):
            rc = v.main(list(argv), chain=chain, root=self.root)
        return rc, out.getvalue(), err.getvalue()

    def test_exit_codes_and_report(self):
        self.p2v()
        rc, out, _ = self.run_main("p2v", "--address", ADDR, "--chain-id", "31337", chain=FakeChain())
        self.assertEqual(rc, 0)
        self.assertIn("ERGEBNIS: alles in Ordnung", out)
        rc, out, _ = self.run_main("p2v", "--address", ADDR, "--chain-id", "31337", chain=FakeChain(name="x"))
        self.assertEqual(rc, 1)
        self.assertIn("[FAIL] name()", out)
        self.assertIn("1 Pruefung(en) fehlgeschlagen", out)

    def test_rpc_error_exits_2_without_a_verdict(self):
        self.p2v()
        rc, out, err = self.run_main("p2v", "--address", ADDR, "--chain-id", "31337",
                                     chain=FakeChain(rpc_fail={"ownerOf"}))
        self.assertEqual(rc, 2)
        self.assertEqual(out, "")
        self.assertIn("keine Aussage", err)

    def test_blocked_preflight_exits_2(self):
        self.p2v(manifest(fee=pf.PLACEHOLDER_FEE))
        rc, _, err = self.run_main("p2v", "--address", ADDR, "--chain-id", "31337", chain=FakeChain())
        self.assertEqual(rc, 2)
        self.assertIn("preflight blockiert", err)
        self.assertIn("Platzhalter", err)

    def test_bad_arguments_exit_2(self):
        self.p2v()
        base = ["p2v", "--chain-id", "31337"]
        for extra, fragment in [
            (["--address", "0x123"], "--address"),
            (["--address", pf.ZERO], "--address"),
            (["--address", ADDR, "--expect-owner", "nope"], "--expect-owner"),
            (["--address", ADDR, "--holder", pf.ZERO], "--holder"),
            (["--address", ADDR, "--minted", "99"], "--minted"),
            (["--address", ADDR, "--minted", "x"], "--minted"),
        ]:
            with self.subTest(extra=extra):
                rc, _, err = self.run_main(*base, *extra, chain=FakeChain())
                self.assertEqual(rc, 2)
                self.assertIn(fragment, err)

    def test_chain_id_is_required(self):
        self.p2v()
        with self.assertRaises(SystemExit) as cm, contextlib.redirect_stderr(io.StringIO()):
            v.main(["p2v", "--address", ADDR], chain=FakeChain(), root=self.root)
        self.assertEqual(cm.exception.code, 2)

    def test_missing_rpc_url_exits_2(self):
        self.p2v()
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("ETH_RPC_URL", None)
            rc, _, err = self.run_main("p2v", "--address", ADDR, "--chain-id", "31337")
        self.assertEqual(rc, 2)
        self.assertIn("ETH_RPC_URL", err)


STUB = '''\
#!{python}
import json, os, sys
spec = json.load(open({spec!r}))
log = open({log!r}, "a")
log.write(json.dumps({{"argv": sys.argv[1:], "rpc": os.environ.get("ETH_RPC_URL")}}) + "\\n")
key = " ".join(a for a in sys.argv[1:] if a != "--json")
hit = spec.get(key)
if hit is None:
    sys.stderr.write("Error: stub kennt nicht: " + key + "\\n"); sys.exit(1)
sys.stdout.write(hit.get("out", ""))
sys.stderr.write(hit.get("err", "").replace("@RPC@", os.environ.get("ETH_RPC_URL", "")))
sys.exit(hit.get("rc", 0))
'''


@unittest.skipIf(os.name == "nt", "Shebang-Stub braucht POSIX")
class CastChainParsing(unittest.TestCase):
    """Die Ausgaben stammen aus einem echten cast 1.5.1 gegen anvil (JSON-Liste, Revert, Verbindungsfehler)."""

    SECRET = "https://rpc.example.org/v2/GEHEIMER-KEY"

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        d = Path(self._tmp.name)
        self.log = d / "calls.log"
        self.spec_path = d / "spec.json"
        self.cast = d / "cast"
        self.cast.write_text(STUB.format(python=sys.executable, spec=str(self.spec_path), log=str(self.log)), encoding="utf-8")
        self.cast.chmod(self.cast.stat().st_mode | stat.S_IEXEC)

    def chain(self, spec: dict) -> v.CastChain:
        self.spec_path.write_text(json.dumps(spec), encoding="utf-8")
        return v.CastChain(self.SECRET, cast=str(self.cast))

    def test_parses_json_lists_and_scalars(self):
        c = self.chain({
            f"call {ADDR} name()(string)": {"out": '[\n  "Blue Dimension P2V"\n]\n'},
            f"call {ADDR} MAX_SUPPLY()(uint256)": {"out": "[\n  12\n]\n"},
            f"call {ADDR} metadataFrozen()(bool)": {"out": "[\n  false\n]\n"},
            f"call {ADDR} royaltyInfo(uint256,uint256)(address,uint256) 1 10000":
                {"out": '[\n  "0xABaBaBaBABabABabAbAbABAbABabababaBaBABaB",\n  750\n]\n'},
            "chain-id": {"out": "31337\n"},
            f"code {ADDR}": {"out": "0x6080604052\n"},
        })
        self.assertEqual(c.call(ADDR, "name()(string)"), ["Blue Dimension P2V"])
        self.assertEqual(c.call(ADDR, "MAX_SUPPLY()(uint256)"), [12])
        self.assertEqual(c.call(ADDR, "metadataFrozen()(bool)"), [False])
        self.assertEqual(c.call(ADDR, "royaltyInfo(uint256,uint256)(address,uint256)", "1", "10000"),
                         ["0xABaBaBaBABabABabAbAbABAbABabababaBaBABaB", 750])
        self.assertEqual(c.chain_id(), 31337)
        self.assertEqual(c.code(ADDR), "0x6080604052")

    def test_revert_carries_the_error_selector(self):
        err = ('Error: server returned an error response: error code 3: execution reverted: custom error '
               '0x7e273289: , data: "0x7e273289000000000000000000000000000000000000000000000000000000000000000d"\n')
        c = self.chain({f"call {ADDR} ownerOf(uint256)(address) 13": {"rc": 1, "err": err}})
        with self.assertRaises(v.Reverted) as cm:
            c.call(ADDR, "ownerOf(uint256)(address)", "13")
        self.assertEqual(cm.exception.data, v.NONEXISTENT_TOKEN)

    def test_connection_error_is_an_rpc_error_without_the_url(self):
        err = "Error: error sending request for url (@RPC@)\n\nContext:\n- Error #0: client error (Connect)\n"
        c = self.chain({f"call {ADDR} name()(string)": {"rc": 1, "err": err}})
        with self.assertRaises(v.RpcError) as cm:
            c.call(ADDR, "name()(string)")
        self.assertNotIn("GEHEIMER", str(cm.exception))
        self.assertNotIn("rpc.example.org", str(cm.exception))

    def test_normalized_url_in_error_is_removed_too(self):
        err = "Error: error sending request for url (https://rpc.example.org/v2/GEHEIMER-KEY/?x=1)\n"
        c = self.chain({"chain-id": {"rc": 1, "err": err}})
        with self.assertRaises(v.RpcError) as cm:
            c.chain_id()
        self.assertNotIn("GEHEIMER", str(cm.exception))

    def test_url_goes_through_the_environment_never_argv(self):
        c = self.chain({"chain-id": {"out": "1\n"}})
        c.chain_id()
        rec = json.loads(self.log.read_text(encoding="utf-8").splitlines()[0])
        self.assertEqual(rec["rpc"], self.SECRET)
        self.assertFalse(any("example.org" in a for a in rec["argv"]), rec["argv"])

    def test_garbage_output_and_missing_binary_are_rpc_errors(self):
        c = self.chain({f"call {ADDR} name()(string)": {"out": "kein json"}})
        with self.assertRaises(v.RpcError):
            c.call(ADDR, "name()(string)")
        with self.assertRaises(v.RpcError):
            v.CastChain(self.SECRET, cast=str(Path(self._tmp.name) / "gibt-es-nicht")).chain_id()

    def test_works_with_verify_end_to_end(self):
        """Ganzer Lauf ueber CastChain mit aufgezeichneten Antworten fuer einen Contract mit 3 Token."""
        spec = {
            "chain-id": {"out": "31337\n"},
            f"code {ADDR}": {"out": "0x6080\n"},
            f"call {ADDR} name()(string)": {"out": '["Blue Dimension P2V"]'},
            f"call {ADDR} symbol()(string)": {"out": '["BDP2V"]'},
            f"call {ADDR} MAX_SUPPLY()(uint256)": {"out": "[3]"},
            f"call {ADDR} MAX_ROYALTY_BPS()(uint96)": {"out": "[1000]"},
            f"call {ADDR} royaltyInfo(uint256,uint256)(address,uint256) 1 10000": {"out": f'["{REAL}", 750]'},
            f"call {ADDR} contractURI()(string)": {"out": f'["ipfs://{CID2}/collection.json"]'},
            f"call {ADDR} totalSupply()(uint256)": {"out": "[3]"},
            f"call {ADDR} owner()(address)": {"out": f'["{OWNER}"]'},
            f"call {ADDR} pendingOwner()(address)": {"out": f'["{pf.ZERO}"]'},
            f"call {ADDR} metadataFrozen()(bool)": {"out": "[false]"},
        }
        for iid in v.INTERFACES.values():
            spec[f"call {ADDR} supportsInterface(bytes4)(bool) {iid}"] = {"out": "[true]"}
        for i in (1, 2, 3):
            spec[f"call {ADDR} ownerOf(uint256)(address) {i}"] = {"out": f'["{HOLDER}"]'}
            spec[f"call {ADDR} tokenURI(uint256)(string) {i}"] = {"out": f'["ipfs://{CID2}/metadata/{i}.json"]'}
        chain = self.chain(spec)
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            for rel, data in (("p2v/collection.json", manifest()), ("p2v/cids.json", {"assets": CID, "metadata": CID2})):
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(json.dumps(data), encoding="utf-8")
            rep = pf.check("p2v", root)
        checks = v.verify(rep, chain, ADDR, chain_id=31337, minted="all", holder=HOLDER)
        self.assertEqual(labels(checks, "FAIL"), [])
        self.assertGreater(len(checks), 15)


class RepoConsistency(unittest.TestCase):
    """Haelt Werkzeug, Contract, Foundry-Test, Runbook und CI zusammen."""

    def read(self, rel: str) -> str:
        return (ROOT / rel).read_text(encoding="utf-8")

    def test_constants_are_pinned_in_the_foundry_test(self):
        t = self.read("contracts/test/BlueDimensionGenesis.t.sol")
        for iid in v.INTERFACES.values():
            self.assertIn(iid, t, f"Interface-ID {iid} fehlt im Foundry-Test")
        self.assertIn(v.NONEXISTENT_TOKEN, t)

    def test_contract_defines_what_the_verifier_reads(self):
        src = self.read("contracts/src/BlueDimensionGenesis.sol")
        for pattern in (
            r"uint256 public immutable MAX_SUPPLY",
            r"uint96 public constant MAX_ROYALTY_BPS = " + f"{pf.MAX_ROYALTY_BPS:_}",
            r"bool public metadataFrozen",
            r"uint256 public totalSupply",
            r"function contractURI\(\) external view returns \(string memory\)",
            r"function tokenURI\(uint256 tokenId\) public view override returns \(string memory\)",
            r"string\.concat\(_baseTokenURI, tokenId\.toString\(\), \"\.json\"\)",
            r"contract BlueDimensionGenesis is ERC721, ERC2981, Ownable2Step",
        ):
            self.assertRegex(src, pattern)
        deploy = self.read("contracts/script/Deploy.s.sol")
        self.assertIn('string.concat("ipfs://", cid, "/metadata/")', deploy)
        self.assertIn('string.concat("ipfs://", cid, "/collection.json")', deploy)

    def test_makefile_target_requires_a_chain_id(self):
        mk = self.read("Makefile")
        self.assertRegex(mk, r"(?m)^verify-deploy:")
        self.assertIn("verify_deploy.py", mk)
        self.assertIn("--chain-id", mk)
        self.assertNotRegex(mk, r"--rpc-url \$\((RPC|ETH)", "RPC-URL gehoert nicht in argv")

    def test_workflow_step_names_are_valid_yaml_scalars(self):
        """Ein ': ' in einem unquotierten Namen macht die ganze Workflow-Datei ungueltig (kein Job laeuft)."""
        for n, line in enumerate(self.read("../.github/workflows/nft.yml").splitlines(), 1):
            m = re.match(r"\s*- name: (.*)$", line)
            if m and not m.group(1).startswith(('"', "'")):
                self.assertNotIn(": ", m.group(1), f"nft.yml Zeile {n}: ': ' im unquotierten Namen")
                self.assertNotIn(" #", m.group(1), f"nft.yml Zeile {n}: ' #' beginnt einen Kommentar")

    def test_ci_runs_all_tool_tests_and_the_local_e2e(self):
        wf = self.read("../.github/workflows/nft.yml")
        self.assertRegex(wf, r'unittest discover -s tools -p "test_\*\.py"')
        self.assertIn("tools/e2e_local.sh", wf)

    def test_runbook_uses_the_verifier_with_chain_ids(self):
        md = self.read("DEPLOY.md")
        self.assertIn("verify-deploy", md)
        self.assertIn("--chain-id 8453", md)
        self.assertIn("84532", md)

    @unittest.skipUnless(shutil.which("bash"), "bash fehlt")
    def test_e2e_script_is_valid_bash_and_uses_no_private_key(self):
        path = ROOT / "tools" / "e2e_local.sh"
        subprocess.run(["bash", "-n", str(path)], check=True)
        text = path.read_text(encoding="utf-8")
        self.assertNotRegex(text, r"0x[0-9a-fA-F]{64}")
        self.assertNotIn("--private-key", text)
        self.assertIn("--unlocked", text)


if __name__ == "__main__":
    unittest.main()
