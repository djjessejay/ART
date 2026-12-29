#!/usr/bin/env python3
"""Bereitschaftsbericht fuer das Deployment beider Kollektionen.

Nur lesend, nur Standardbibliothek, kein Netz. Prueft Manifest, cids.json und Freigaben
und gibt den Export-Block fuer `forge script script/Deploy.s.sol` aus.

  python3 tools/preflight.py [genesis|p2v|all]   Bericht (Exit 1, sobald eine Kollektion blockiert ist)
  python3 tools/preflight.py p2v --env           nur der Export-Block (Exit 1, wenn blockiert)
  python3 tools/preflight.py all --json          maschinenlesbar

Die Konstanten spiegeln tools/build_metadata.py, tools/build_p2v.py und den Contract
(MAX_ROYALTY_BPS). tools/test_preflight.py bricht, wenn sie auseinanderlaufen.
"""
from __future__ import annotations

import argparse
import json
import re
import shlex
import sys
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ZERO = "0x0000000000000000000000000000000000000000"
PLACEHOLDER_FEE = "0x1111111111111111111111111111111111111111"
MAX_ROYALTY_BPS = 1_000  # BlueDimensionGenesis.MAX_ROYALTY_BPS (10 %)
ADDRESS_RE = re.compile(r"^0x[0-9a-fA-F]{40}$")
CID_RE = re.compile(r"^b[a-z2-7]{50,}$")  # CIDv1, base32 (bafy... fuer Verzeichnisse)

COLLECTIONS = {
    "genesis": {
        "manifest": "collection.json",
        "cids": "cids.json",
        "asset_key": "images",
        "ok_states": {"done"},  # wie build_metadata.py
        "pin": "make pin-genesis",
    },
    "p2v": {
        "manifest": "p2v/collection.json",
        "cids": "p2v/cids.json",
        "asset_key": "assets",
        "ok_states": {"done", "accepted"},  # wie build_p2v.py
        "pin": "make pin-p2v",
    },
}


@dataclass
class Report:
    key: str
    name: str = ""
    symbol: str = ""
    blockers: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    infos: list[str] = field(default_factory=list)
    env: dict[str, str] = field(default_factory=dict)  # fehlende Werte fehlen hier
    open_env: list[str] = field(default_factory=list)  # Variablen, die der Nutzer setzen muss
    mint: list[int] = field(default_factory=list)  # IDs mit Status mint (sortiert)
    hold: list[int] = field(default_factory=list)  # reservierte IDs (Status hold, sortiert)

    @property
    def ready(self) -> bool:
        return not self.blockers


def _load(path: Path, rep: Report, label: str, hint: str = ""):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        rep.blockers.append(f"{label} fehlt{hint}")
    except (OSError, ValueError) as e:
        rep.blockers.append(f"{label} nicht lesbar: {e}")
    return None


def check(key: str, root: Path = ROOT) -> Report:
    cfg = COLLECTIONS[key]
    rep = Report(key=key)
    manifest = _load(root / cfg["manifest"], rep, cfg["manifest"])
    if manifest is None:
        return rep
    col = manifest.get("collection", {})
    tokens = manifest.get("tokens", [])

    # --- Name und Symbol (muessen zum on-chain name()/symbol() passen)
    rep.name = str(col.get("name", "")).strip()
    rep.symbol = str(col.get("symbol", "")).strip()
    if not rep.name or not rep.symbol:
        rep.blockers.append("collection.name oder collection.symbol fehlt")

    # --- Royalty-Empfaenger und -Satz
    fee = str(col.get("fee_recipient", ""))
    if not ADDRESS_RE.match(fee):
        rep.blockers.append(f"fee_recipient ist keine Adresse (0x + 40 Hex): {fee!r}")
    elif fee.lower() == ZERO:
        rep.blockers.append("fee_recipient ist die Nulladresse")
    elif fee.lower() == PLACEHOLDER_FEE:
        rep.blockers.append("fee_recipient ist noch der Platzhalter 0x1111...1111")
    bps = col.get("seller_fee_basis_points")
    if not isinstance(bps, int) or isinstance(bps, bool) or not 0 <= bps <= MAX_ROYALTY_BPS:
        rep.blockers.append(f"seller_fee_basis_points muss 0..{MAX_ROYALTY_BPS} sein, gefunden {bps!r}")
    else:
        rep.infos.append(f"Royalty {bps / 100:.2f} % ({bps} bps, Contract-Obergrenze {MAX_ROYALTY_BPS})")

    # --- CIDs
    cids = _load(root / cfg["cids"], rep, cfg["cids"], f" (erzeugt von {cfg['pin']})")
    meta_cid = ""
    if cids is not None:
        for k in (cfg["asset_key"], "metadata"):
            v = cids.get(k, "")
            if not CID_RE.match(str(v)):
                rep.blockers.append(f"{cfg['cids']}: '{k}' ist keine CIDv1 ({v!r}), erneut {cfg['pin']}")
        meta_cid = str(cids.get("metadata", ""))

    # --- Token, Freigaben, Menge
    mint, hold = [], []
    for t in tokens:
        status, tid = t.get("status"), t.get("id")
        if status not in ("mint", "hold"):
            continue
        if not isinstance(tid, int) or tid < 1:
            rep.blockers.append(f"Token {t.get('name')!r} hat keine gueltige ID ({tid!r})")
            continue
        (mint if status == "mint" else hold).append(tid)
        if status != "mint":
            continue
        for c in t.get("clearance", []):
            if c.get("state") not in cfg["ok_states"]:
                rep.blockers.append(f"Token {tid} ({t['name']}): Freigabe offen: {c.get('item')}")
            elif c.get("state") == "accepted":
                rep.infos.append(
                    f"Token {tid}: Freigabe auf eigene Verantwortung ({c.get('accepted_by')}, "
                    f"{c.get('accepted_on')}): {c.get('item')}"
                )
    mint, hold = sorted(mint), sorted(hold)
    rep.mint, rep.hold = mint, hold
    all_ids = sorted(mint + hold)
    if len(set(all_ids)) != len(all_ids):
        rep.blockers.append(f"doppelte Token-IDs in mint/hold: {all_ids}")
    elif all_ids != list(range(1, len(all_ids) + 1)):
        rep.blockers.append(f"Token-IDs (mint + hold) muessen luckenlos ab 1 laufen, gefunden {all_ids}")
    max_supply = len(all_ids)
    if max_supply == 0:
        rep.blockers.append("keine Token mit Status mint oder hold")
    rep.infos.append(f"MAX_SUPPLY {max_supply}, mintbar {mint}, reserviert (hold) {hold}")

    # --- Export-Block
    rep.env["NAME"] = rep.name
    rep.env["SYMBOL"] = rep.symbol
    rep.env["MAX_SUPPLY"] = str(max_supply)
    if ADDRESS_RE.match(fee) and fee.lower() not in (ZERO, PLACEHOLDER_FEE):
        rep.env["ROYALTY_RECEIVER"] = fee
    if isinstance(bps, int) and not isinstance(bps, bool) and 0 <= bps <= MAX_ROYALTY_BPS:
        rep.env["ROYALTY_BPS"] = str(bps)
    if CID_RE.match(meta_cid):
        rep.env["METADATA_CID"] = meta_cid
    prefix = mint == list(range(1, len(mint) + 1))
    if mint and prefix:
        rep.env["MINT_COUNT"] = str(len(mint))
    elif mint:
        rep.warnings.append(
            f"Mintbare IDs {mint} sind kein Praefix 1..N. Deploy.s.sol mintet 1..MINT_COUNT: "
            "ohne MINT_TO deployen und die IDs einzeln mit mint(to, id) minten."
        )
    rep.open_env = ["OWNER"] + (["MINT_TO"] if prefix and mint else [])
    return rep


def env_block(rep: Report) -> str:
    """Export-Block in der Reihenfolge, wie Deploy.s.sol sie liest."""
    order = ["OWNER", "NAME", "SYMBOL", "METADATA_CID", "MAX_SUPPLY", "ROYALTY_RECEIVER", "ROYALTY_BPS", "MINT_TO", "MINT_COUNT"]
    lines = []
    for k in order:
        if k in rep.env:
            lines.append(f"export {k}={shlex.quote(rep.env[k])}")
        elif k in rep.open_env:
            lines.append(f"export {k}=<setzen: {'Ledger-Adresse' if k == 'OWNER' else 'Empfaengeradresse der Mints'}>")
        else:
            # Nicht bestimmbare Werte aktiv loeschen. Ein blosser Kommentar liesse veraltete Exporte
            # einer frueheren Kollektion stehen, und Deploy.s.sol wuerde sie ohne Rueckfrage nutzen
            # (zum Beispiel MINT_COUNT=3 mit einer gehaltenen ID 2: Mint von 1..3).
            why = (
                "kein Batch-Mint, IDs einzeln mit mint(to, id) minten"
                if k in ("MINT_TO", "MINT_COUNT")
                else "noch nicht bestimmbar, siehe Blocker"
            )
            lines.append(f"unset {k}  # {why}")
    return "\n".join(lines)


def render(rep: Report) -> str:
    head = f"{rep.key}: {rep.name or '?'} / {rep.symbol or '?'}  ->  {'BEREIT' if rep.ready else 'BLOCKIERT'}"
    out = [head, "-" * len(head)]
    out += [f"  [block] {b}" for b in rep.blockers]
    out += [f"  [warn]  {w}" for w in rep.warnings]
    out += [f"  [info]  {i}" for i in rep.infos]
    out += ["", "  Export-Block fuer Deploy.s.sol:"]
    out += ["    " + line for line in env_block(rep).splitlines()]
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("which", nargs="?", default="all", choices=["genesis", "p2v", "all"])
    ap.add_argument("--env", action="store_true", help="nur den Export-Block ausgeben (Exit 1, wenn blockiert)")
    ap.add_argument("--json", action="store_true", help="maschinenlesbare Ausgabe")
    a = ap.parse_args(argv)
    keys = list(COLLECTIONS) if a.which == "all" else [a.which]
    reps = [check(k) for k in keys]

    if a.env:
        if len(reps) != 1:
            ap.error("--env braucht genau eine Kollektion (genesis oder p2v)")
        if not reps[0].ready:
            for b in reps[0].blockers:
                print(f"[block] {b}", file=sys.stderr)
            return 1
        print(env_block(reps[0]))
        return 0
    if a.json:
        print(json.dumps([{**r.__dict__, "ready": r.ready} for r in reps], ensure_ascii=False, indent=2))
    else:
        print("\n\n".join(render(r) for r in reps))
    return 0 if all(r.ready for r in reps) else 1


if __name__ == "__main__":
    sys.exit(main())
