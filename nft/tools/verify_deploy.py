#!/usr/bin/env python3
"""Prueft einen deployten Contract gegen das Manifest (nur lesend, ueber `cast call`).

  export ETH_RPC_URL=...            # Umgebungsvariable von cast; die URL kommt nie in argv oder Ausgabe
  python3 tools/verify_deploy.py p2v --address 0x... --chain-id 84532
  python3 tools/verify_deploy.py genesis --address 0x... --chain-id 8453 \\
      --expect-owner 0x<safe> --expect-frozen yes --minted all

Erwartungen kommen aus `preflight` (Manifest und cids.json): Name, Symbol, MAX_SUPPLY, Royalty
(Empfaenger und Satz), METADATA_CID. Geprueft wird zusaetzlich:
  - die Kette ist die, die man meint (--chain-id ist Pflicht),
  - an der Adresse liegt Code, und er ist dieser Contract (MAX_ROYALTY_BPS, ERC-165),
  - kein Token mit Status hold ist gemintet (Kern der Pruefung),
  - totalSupply stimmt mit der Zahl der geminteten IDs ueberein, jede tokenURI zeigt auf die CID,
  - optional Owner, Freeze-Stand, Halter der Token und welche IDs gemintet sein sollen.

Exit 0: alles in Ordnung. Exit 1: mindestens eine Pruefung schlug fehl. Exit 2: Pruefung nicht
moeglich (preflight blockiert, RPC nicht erreichbar, falsche Eingabe). Ein RPC-Fehler gilt nie
als "nicht gemintet".
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

sys.path.insert(0, str(Path(__file__).resolve().parent))
import preflight as pf  # noqa: E402

# ERC-165 Interface-IDs. tools/test_verify_deploy.py und contracts/test pruefen sie gegen den Contract.
INTERFACES = {
    "ERC-721": "0x80ac58cd",
    "ERC-2981": "0x2a55205a",
    "EIP-4906": "0x49064906",
}
# bytes4(keccak256("ERC721NonexistentToken(uint256)")) aus OpenZeppelin 5.x IERC721Errors.
NONEXISTENT_TOKEN = "0x7e273289"
MINT_MODES = ("any", "none", "all")


class Reverted(Exception):
    """Der Aufruf lief auf der Kette, der Contract hat ihn zurueckgewiesen."""

    def __init__(self, data: str = ""):
        super().__init__(data)
        self.data = data


class RpcError(Exception):
    """Kein Ergebnis von der Kette (Verbindung, falsche URL, Zeitueberschreitung)."""


class Chain(Protocol):
    def chain_id(self) -> int: ...
    def code(self, address: str) -> str: ...
    def call(self, address: str, sig: str, *args: str) -> list: ...


class CastChain:
    """Duenne Huelle um `cast`. Die RPC-URL liegt nur in ETH_RPC_URL und wird aus Meldungen entfernt."""

    def __init__(self, rpc_url: str, cast: str = "cast", timeout: int = 60):
        self.rpc_url, self.cast, self.timeout = rpc_url, cast, timeout

    def _run(self, args: list[str]) -> str:
        env = {**os.environ, "ETH_RPC_URL": self.rpc_url}
        try:
            p = subprocess.run([self.cast, *args], capture_output=True, text=True, env=env, timeout=self.timeout)
        except FileNotFoundError:
            raise RpcError(f"{self.cast!r} nicht gefunden (Foundry installieren)") from None
        except subprocess.TimeoutExpired:
            raise RpcError(f"Zeitueberschreitung nach {self.timeout} s") from None
        if p.returncode != 0:
            err = (p.stderr or p.stdout).replace(self.rpc_url, "<RPC_URL>")
            err = re.sub(r"https?://[^\s)'\"]+", "<URL>", err).strip()  # cast kann die URL normalisiert ausgeben
            if "execution reverted" in err:
                m = re.search(r"0x[0-9a-fA-F]{8}", err)
                raise Reverted(m.group(0).lower() if m else "")
            raise RpcError(err.splitlines()[0] if err else f"cast {args[0]} Exit {p.returncode}")
        return p.stdout

    def chain_id(self) -> int:
        return int(self._run(["chain-id"]).strip())

    def code(self, address: str) -> str:
        return self._run(["code", address]).strip()

    def call(self, address: str, sig: str, *args: str) -> list:
        out = self._run(["call", address, sig, *args, "--json"])
        try:
            val = json.loads(out)
        except ValueError:
            raise RpcError(f"unerwartete Ausgabe von cast call {sig}: {out[:80]!r}") from None
        return val if isinstance(val, list) else [val]


@dataclass
class Check:
    status: str  # "ok" | "FAIL" | "info"
    label: str
    detail: str = ""


def _eq_addr(a: str, b: str) -> bool:
    return str(a).lower() == str(b).lower()


def parse_ids(spec: str, max_supply: int) -> list[int]:
    """'1-7', '1,3,5' oder '1-3,9' -> sortierte IDs. Wirft ValueError bei Muell oder IDs ausserhalb 1..max_supply."""
    ids: set[int] = set()
    for part in spec.split(","):
        m = re.fullmatch(r"\s*(\d+)(?:\s*-\s*(\d+))?\s*", part)
        if not m:
            raise ValueError(f"ungueltige ID-Angabe {part!r}")
        lo, hi = int(m.group(1)), int(m.group(2) or m.group(1))
        if lo > hi:
            raise ValueError(f"ungueltiger Bereich {part!r}")
        ids.update(range(lo, hi + 1))
    bad = sorted(i for i in ids if not 1 <= i <= max_supply)
    if bad:
        raise ValueError(f"IDs ausserhalb 1..{max_supply}: {bad}")
    return sorted(ids)


def verify(
    rep: pf.Report,
    chain: Chain,
    address: str,
    *,
    chain_id: int,
    expect_owner: str | None = None,
    expect_frozen: bool | None = None,
    holder: str | None = None,
    minted: str = "any",
) -> list[Check]:
    """Fuehrt alle Pruefungen aus. Wirft RpcError, wenn die Kette nicht antwortet."""
    out: list[Check] = []

    def add(ok: bool, label: str, detail: str = "") -> None:
        out.append(Check("ok" if ok else "FAIL", label, detail))

    def info(label: str, detail: str = "") -> None:
        out.append(Check("info", label, detail))

    def read(sig: str, *args: str):
        return chain.call(address, sig, *args)[0]

    max_supply = int(rep.env["MAX_SUPPLY"])
    cid = rep.env["METADATA_CID"]
    base = f"ipfs://{cid}/metadata/"

    # --- Kette und Code
    got = chain.chain_id()
    add(got == chain_id, "Chain-ID", f"erwartet {chain_id}, gefunden {got}")
    code = chain.code(address)
    has_code = code not in ("", "0x")
    add(has_code, "Code an der Adresse", f"{(len(code) - 2) // 2} Bytes" if has_code else "kein Code")
    if not has_code:
        return out  # alle weiteren Aufrufe waeren sinnlos

    def guarded(label: str, fn):
        """Contract-Revert zaehlt als Fehlschlag dieser Pruefung, RPC-Fehler brechen den Lauf ab."""
        try:
            return fn()
        except Reverted as e:
            add(False, label, f"Aufruf revertiert {e.data}".strip())
            return None

    # --- Identitaet des Contracts
    v = guarded("name()", lambda: read("name()(string)"))
    if v is not None:
        add(v == rep.name, "name()", f"erwartet {rep.name!r}, gefunden {v!r}")
    v = guarded("symbol()", lambda: read("symbol()(string)"))
    if v is not None:
        add(v == rep.symbol, "symbol()", f"erwartet {rep.symbol!r}, gefunden {v!r}")
    v = guarded("MAX_SUPPLY()", lambda: read("MAX_SUPPLY()(uint256)"))
    if v is not None:
        add(int(v) == max_supply, "MAX_SUPPLY()", f"erwartet {max_supply}, gefunden {v}")
    v = guarded("MAX_ROYALTY_BPS()", lambda: read("MAX_ROYALTY_BPS()(uint96)"))
    if v is not None:
        add(int(v) == pf.MAX_ROYALTY_BPS, "MAX_ROYALTY_BPS()", f"erwartet {pf.MAX_ROYALTY_BPS}, gefunden {v}")
    for iname, iid in INTERFACES.items():
        v = guarded(f"ERC-165 {iname}", lambda iid=iid: read("supportsInterface(bytes4)(bool)", iid))
        if v is not None:
            add(v is True, f"ERC-165 {iname}", f"{iid}: {v}")

    # --- Royalty und Collection-URI
    r = guarded("royaltyInfo", lambda: chain.call(address, "royaltyInfo(uint256,uint256)(address,uint256)", "1", "10000"))
    if r is not None:
        receiver, amount = str(r[0]), int(r[1])
        add(_eq_addr(receiver, rep.env["ROYALTY_RECEIVER"]), "Royalty-Empfaenger",
            f"erwartet {rep.env['ROYALTY_RECEIVER']}, gefunden {receiver}")
        add(amount == int(rep.env["ROYALTY_BPS"]), "Royalty-Satz (bps)",
            f"erwartet {rep.env['ROYALTY_BPS']}, gefunden {amount}")
    v = guarded("contractURI()", lambda: read("contractURI()(string)"))
    if v is not None:
        want = f"ipfs://{cid}/collection.json"
        add(v == want, "contractURI()", f"erwartet {want}, gefunden {v}")

    # --- Token: wer ist gemintet?
    found: dict[int, str] = {}
    for tid in range(1, max_supply + 1):
        try:
            found[tid] = str(read("ownerOf(uint256)(address)", str(tid)))
        except Reverted as e:
            if e.data == NONEXISTENT_TOKEN:
                continue
            add(False, f"ownerOf({tid})", f"unerwarteter Revert {e.data or '(ohne Daten)'}")
    ids = sorted(found)
    info("gemintete IDs", ", ".join(map(str, ids)) or "keine")

    held = sorted(set(ids) & set(rep.hold))
    add(not held, "reservierte IDs (hold) sind ungemintet",
        f"reserviert {rep.hold or 'keine'}" if not held else f"GEMINTET: {held}")
    v = guarded("totalSupply()", lambda: read("totalSupply()(uint256)"))
    if v is not None:
        add(int(v) == len(ids), "totalSupply() = Zahl der geminteten IDs", f"totalSupply {v}, gemintet {len(ids)}")

    if minted == "none":
        want_ids: list[int] | None = []
    elif minted == "all":
        want_ids = list(rep.mint)
    elif minted == "any":
        want_ids = None
    else:
        want_ids = parse_ids(minted, max_supply)
    if want_ids is not None:
        add(ids == want_ids, "gemintete IDs wie erwartet", f"erwartet {want_ids or 'keine'}, gefunden {ids or 'keine'}")

    bad_uri = []
    for tid in ids:
        u = guarded(f"tokenURI({tid})", lambda tid=tid: read("tokenURI(uint256)(string)", str(tid)))
        if u is not None and u != f"{base}{tid}.json":
            bad_uri.append((tid, u))
    add(not bad_uri, "tokenURI zeigt auf die CID aus cids.json",
        f"{len(ids)} geprueft" if not bad_uri else "; ".join(f"{t}: {u}" for t, u in bad_uri[:3]))

    if holder is not None:
        wrong = sorted(t for t, o in found.items() if not _eq_addr(o, holder))
        add(not wrong, "Halter der geminteten Token", f"erwartet {holder}" if not wrong else f"andere Halter bei {wrong}")

    # --- Owner und Freeze
    owner = guarded("owner()", lambda: read("owner()(address)"))
    if owner is not None:
        if expect_owner is not None:
            add(_eq_addr(owner, expect_owner), "owner()", f"erwartet {expect_owner}, gefunden {owner}")
        else:
            info("owner()", str(owner))
    pend = guarded("pendingOwner()", lambda: read("pendingOwner()(address)"))
    if pend is not None and not _eq_addr(pend, pf.ZERO):
        info("pendingOwner() offen", f"{pend} muss acceptOwnership() aufrufen")
    frozen = guarded("metadataFrozen()", lambda: read("metadataFrozen()(bool)"))
    if frozen is not None:
        if expect_frozen is not None:
            add(frozen is expect_frozen, "metadataFrozen()", f"erwartet {str(expect_frozen).lower()}, gefunden {str(frozen).lower()}")
        else:
            info("metadataFrozen()", str(frozen).lower())
    return out


def render(key: str, address: str, checks: list[Check]) -> str:
    lines = [f"{key}: {address}", "-" * 43]
    for c in checks:
        tag = {"ok": "[ok]  ", "FAIL": "[FAIL]", "info": "[info]"}[c.status]
        lines.append(f"  {tag} {c.label}" + (f": {c.detail}" if c.detail else ""))
    fails = sum(c.status == "FAIL" for c in checks)
    lines.append("")
    lines.append("  ERGEBNIS: " + ("alles in Ordnung" if not fails else f"{fails} Pruefung(en) fehlgeschlagen"))
    return "\n".join(lines)


def main(argv: list[str] | None = None, chain: Chain | None = None, root: Path = pf.ROOT) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("collection", choices=list(pf.COLLECTIONS))
    ap.add_argument("--address", required=True, help="Contract-Adresse aus der Deploy-Ausgabe")
    ap.add_argument("--chain-id", type=int, required=True, help="Pflicht: 84532 Base Sepolia, 8453 Base, 31337 lokal")
    ap.add_argument("--expect-owner", help="erwarteter owner() (nach der Uebergabe: die Multisig)")
    ap.add_argument("--expect-frozen", choices=["yes", "no"], help="erwarteter Stand von metadataFrozen()")
    ap.add_argument("--holder", help="alle geminteten Token muessen dieser Adresse gehoeren (MINT_TO)")
    ap.add_argument("--minted", default="any",
                    help="any (Standard: nur IDs aus dem Manifest), none, all (jede mintbare ID) oder IDs wie 1-7 / 1,3,5")
    a = ap.parse_args(argv)

    for flag, val in (("--address", a.address), ("--expect-owner", a.expect_owner), ("--holder", a.holder)):
        if val is not None and (not pf.ADDRESS_RE.match(val) or val.lower() == pf.ZERO):
            print(f"{flag}: keine gueltige Adresse (0x + 40 Hex, nicht die Nulladresse): {val!r}", file=sys.stderr)
            return 2
    rep = pf.check(a.collection, root)
    if not rep.ready:
        print(f"{a.collection}: preflight blockiert, die Erwartungen sind nicht bestimmbar:", file=sys.stderr)
        for b in rep.blockers:
            print(f"  [block] {b}", file=sys.stderr)
        return 2
    if a.minted not in MINT_MODES:
        try:
            parse_ids(a.minted, int(rep.env["MAX_SUPPLY"]))
        except ValueError as e:
            print(f"--minted: {e}", file=sys.stderr)
            return 2

    if chain is None:
        rpc = os.environ.get("ETH_RPC_URL", "")
        if not rpc:
            print("ETH_RPC_URL ist nicht gesetzt (export ETH_RPC_URL=$BASE_SEPOLIA_RPC_URL)", file=sys.stderr)
            return 2
        chain = CastChain(rpc, cast=os.environ.get("CAST", "cast"))
    try:
        checks = verify(
            rep, chain, a.address, chain_id=a.chain_id, expect_owner=a.expect_owner,
            expect_frozen=None if a.expect_frozen is None else a.expect_frozen == "yes",
            holder=a.holder, minted=a.minted,
        )
    except (RpcError, Reverted) as e:
        print(f"RPC-Fehler, keine Aussage moeglich: {e}", file=sys.stderr)
        return 2
    print(render(a.collection, a.address, checks))
    return 0 if all(c.status != "FAIL" for c in checks) else 1


if __name__ == "__main__":
    sys.exit(main())
