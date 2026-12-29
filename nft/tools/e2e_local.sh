#!/usr/bin/env bash
# Lokaler Ende-zu-Ende-Lauf ohne Schluessel und ohne echtes Netz:
#   Manifest -> preflight --env -> Deploy.s.sol (forge script) -> anvil -> verify_deploy
#
# anvil entsperrt seine Entwicklungskonten; forge und cast signieren mit --unlocked. Es gibt keinen
# Private Key in diesem Skript und nichts, was auf eine echte Kette zeigt.
#
# Die Manifeste im Repo tragen noch den Platzhalter als Royalty-Empfaenger und es gibt keine
# cids.json. Das Skript arbeitet deshalb in einer temporaeren Kopie, setzt dort eine Testadresse
# und Dummy-CIDs und laesst das Repo unveraendert.
#
#   bash tools/e2e_local.sh                  # forge, cast, anvil aus PATH
#   FORGE=... CAST=... ANVIL=... CONTRACTS_DIR=... bash tools/e2e_local.sh
set -euo pipefail

NFT="$(cd "$(dirname "$0")/.." && pwd)"
FORGE="${FORGE:-forge}"
CAST="${CAST:-cast}"
ANVIL="${ANVIL:-anvil}"
CONTRACTS_DIR="${CONTRACTS_DIR:-$NFT/contracts}"
export CAST

TMP="$(mktemp -d)"
ANVIL_PID=""
cleanup() {
  [ -z "$ANVIL_PID" ] || kill "$ANVIL_PID" 2>/dev/null || true
  rm -rf "$TMP"
}
trap cleanup EXIT

step() { printf '\n== %s\n' "$*"; }
die() { printf 'FEHLER: %s\n' "$*" >&2; exit 1; }

# --- Fixture: Kopie der Manifeste und Werkzeuge mit Testadresse und Dummy-CIDs
step "Fixture"
mkdir -p "$TMP/nft/p2v"
cp -r "$NFT/tools" "$TMP/nft/tools"
cp "$NFT/collection.json" "$TMP/nft/collection.json"
cp "$NFT/p2v/collection.json" "$TMP/nft/p2v/collection.json"
python3 - "$TMP/nft" <<'PYEND'
import json, sys
root = sys.argv[1]
TEST_FEE = "0x" + "ab" * 20  # nur in der temporaeren Kopie
CID = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi"
for rel, assets in (("collection.json", "images"), ("p2v/collection.json", "assets")):
    d = json.load(open(f"{root}/{rel}", encoding="utf-8"))
    d["collection"]["fee_recipient"] = TEST_FEE
    json.dump(d, open(f"{root}/{rel}", "w", encoding="utf-8"), ensure_ascii=False)
    json.dump({assets: CID, "metadata": CID}, open(f"{root}/{rel.replace('collection', 'cids')}", "w"))
PYEND
echo "Testadresse und Dummy-CIDs nur in $TMP/nft"

# --- anvil auf freiem Port
step "anvil"
PORT="$(python3 -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
RPC="http://127.0.0.1:$PORT"
"$ANVIL" --port "$PORT" --chain-id 31337 --silent >"$TMP/anvil.log" 2>&1 &
ANVIL_PID=$!
for _ in $(seq 1 50); do
  "$CAST" chain-id --rpc-url "$RPC" >/dev/null 2>&1 && break
  kill -0 "$ANVIL_PID" 2>/dev/null || { cat "$TMP/anvil.log" >&2; die "anvil ist beendet"; }
  sleep 0.2
done
"$CAST" chain-id --rpc-url "$RPC" >/dev/null 2>&1 || die "anvil antwortet nicht auf $RPC"
export ETH_RPC_URL="$RPC"  # cast und verify_deploy lesen die URL aus dem Environment
mapfile -t ACC < <("$CAST" rpc eth_accounts | python3 -c 'import json, sys; print("\n".join(json.load(sys.stdin)[:3]))')
OWNER_ADDR="${ACC[0]}"; HOLDER="${ACC[1]}"; NEW_OWNER="${ACC[2]}"
echo "Chain 31337 auf Port $PORT, Owner $OWNER_ADDR, Halter $HOLDER, spaeterer Owner $NEW_OWNER"

verify() { python3 "$TMP/nft/tools/verify_deploy.py" "$@"; }
send() { "$CAST" send --unlocked --from "$1" "$2" "${@:3}" >/dev/null; }

deploy() {  # $1 = genesis|p2v ; setzt ADDR
  local blk out
  blk="$(python3 "$TMP/nft/tools/preflight.py" "$1" --env)"
  out="$(
    eval "$(printf '%s\n' "$blk" | grep -v '<setzen')"
    export OWNER="$OWNER_ADDR" MINT_TO="$HOLDER"
    cd "$CONTRACTS_DIR" && "$FORGE" script script/Deploy.s.sol --rpc-url "$RPC" --unlocked --sender "$OWNER" --broadcast 2>&1
  )" || { printf '%s\n' "$out" >&2; die "forge script ($1) schlug fehl"; }
  ADDR="$(printf '%s\n' "$out" | grep -Eo 'Contract: 0x[0-9a-fA-F]{40}' | head -1 | cut -d' ' -f2)"
  [ -n "$ADDR" ] || { printf '%s\n' "$out" >&2; die "keine Contract-Adresse in der Ausgabe ($1)"; }
  echo "$1 deployt: $ADDR"
}

expect_fail() {  # $1 = Muster in der Ausgabe, Rest = Argumente fuer verify; erwartet Exit 1
  local pat="$1" out rc=0; shift
  out="$(verify "$@" 2>&1)" || rc=$?
  [ "$rc" -eq 1 ] || { printf '%s\n' "$out" >&2; die "erwartet Exit 1, erhalten $rc"; }
  printf '%s\n' "$out" | grep -q "$pat" || { printf '%s\n' "$out" >&2; die "Muster '$pat' fehlt in der Ausgabe"; }
  echo "  erwartet fehlgeschlagen: $pat"
}

# --- Genesis: 9 IDs, 1..7 gemintet, 8 und 9 reserviert
step "Genesis"
deploy genesis
GENESIS="$ADDR"
verify genesis --address "$GENESIS" --chain-id 31337 --minted all --holder "$HOLDER" --expect-owner "$OWNER_ADDR" --expect-frozen no | tail -3
send "$OWNER_ADDR" "$GENESIS" "mint(address,uint256)" "$HOLDER" 8
expect_fail "GEMINTET: \[8\]" genesis --address "$GENESIS" --chain-id 31337
expect_fail "Chain-ID" genesis --address "$GENESIS" --chain-id 8453

# --- P2V: 12 IDs, alle gemintet; danach Freeze und zweistufige Ownership-Uebergabe
step "P2V"
deploy p2v
P2V="$ADDR"
verify p2v --address "$P2V" --chain-id 31337 --minted all --holder "$HOLDER" --expect-owner "$OWNER_ADDR" --expect-frozen no | tail -3
expect_fail "name()" genesis --address "$P2V" --chain-id 31337
send "$OWNER_ADDR" "$P2V" "freezeMetadata()"
send "$OWNER_ADDR" "$P2V" "transferOwnership(address)" "$NEW_OWNER"
expect_fail "owner()" p2v --address "$P2V" --chain-id 31337 --expect-owner "$NEW_OWNER"  # noch nicht angenommen
send "$NEW_OWNER" "$P2V" "acceptOwnership()"
verify p2v --address "$P2V" --chain-id 31337 --minted all --expect-owner "$NEW_OWNER" --expect-frozen yes | tail -3

printf '\nE2E OK: beide Kollektionen deployt, verifiziert und die Fehlerfaelle schlagen an.\n'
