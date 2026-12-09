#!/usr/bin/env bash
# IPFS-Pinning in zwei Stufen ueber eine LOKALE Kubo-Node, fuer beide Kollektionen.
#
#   Nutzung: tools/pin.sh [genesis|p2v|all]      (Standard: all)
#
#   genesis  Stufe 1: assets/clean        -> IMAGES_CID    (cids.json: images)
#            Stufe 2: build/              -> METADATA_CID  (cids.json: metadata)
#   p2v      Stufe 1: build/p2v/assets    -> ASSETS_CID    (p2v/cids.json: assets)
#            Stufe 2: metadata + collection.json -> METADATA_CID (p2v/cids.json: metadata)
#
# Reihenfolge ist Absicht: Die Asset-CID haengt nicht von der Royalty-Adresse ab und wird
# vor dem strikten Metadaten-Build in die cids.json geschrieben. Steht noch die Platzhalter-
# Adresse in collection.json, bricht Stufe 2 ab, die Asset-CID bleibt aber erhalten.
# Bei "all" laufen beide Kollektionen unabhaengig; der Exit-Code ist 1, wenn eine scheitert.
#
# Voraussetzungen p2v: node mit three + playwright im NODE_PATH (Vorschauen per three.js).
#
# Sicherheit:
#   - Kubo-API nur auf 127.0.0.1:5001 (niemals oeffentlich exponieren).
#     Pruefen: ipfs config Addresses.API  -> /ip4/127.0.0.1/tcp/5001
#   - Optionaler Remote-Pinning-Service (z. B. Pinata) ueber Kubo "pin remote",
#     Token liegt im Kubo-Keystore, nicht in diesem Repo.
#   - CIDv1 + raw-leaves fuer stabile, gateway-freundliche CIDs.
set -euo pipefail

# Absoluten Skriptpfad vor dem cd festhalten, sonst brechen die Aufrufe unten
# beim Start aus einem anderen Verzeichnis (z. B. bash nft/tools/pin.sh all).
self="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
cd "$(dirname "$self")/.."
stage="${1:-all}"

if [[ "$stage" == "all" ]]; then
  rc=0
  bash "$self" genesis || rc=1
  echo
  bash "$self" p2v || rc=1
  exit "$rc"
fi
[[ "$stage" == "genesis" || "$stage" == "p2v" ]] || { echo "Nutzung: $0 [genesis|p2v|all]"; exit 2; }

command -v ipfs >/dev/null || { echo "kubo (ipfs) nicht installiert"; exit 1; }

api="$(ipfs config Addresses.API)"
case "$api" in
  /ip4/127.0.0.1/*|/ip6/::1/*) ;;
  *) echo "ABBRUCH: Kubo-API ist nicht auf localhost gebunden ($api)"; exit 1 ;;
esac

add_dir()  { ipfs add -Q -r --cid-version=1 --raw-leaves --pin=true "$1"; }
hash_dir() { ipfs add -n -Q -r --cid-version=1 --raw-leaves "$1"; }

remote_pin() { # name cid
  if [[ -n "${IPFS_REMOTE_SERVICE:-}" ]]; then
    ipfs pin remote add --service="$IPFS_REMOTE_SERVICE" --name="$1" "$2"
  fi
}

pin_genesis() {
  echo "[genesis 1/4] Assets vorbereiten"
  python3 tools/prepare_assets.py

  echo "[genesis 2/4] Bilder pinnen"
  IMAGES_CID="$(add_dir assets/clean)"
  echo "      IMAGES_CID=$IMAGES_CID"
  printf '{\n  "images": "%s"\n}\n' "$IMAGES_CID" > cids.json

  echo "[genesis 3/4] Metadaten bauen (strict)"
  python3 tools/build_metadata.py --strict

  echo "[genesis 4/4] Metadaten pinnen"
  METADATA_CID="$(add_dir build)"
  printf '{\n  "images": "%s",\n  "metadata": "%s"\n}\n' "$IMAGES_CID" "$METADATA_CID" > cids.json
  echo "      METADATA_CID=$METADATA_CID"

  remote_pin bdg-images "$IMAGES_CID"
  remote_pin bdg-metadata "$METADATA_CID"

  cat <<EOF

Genesis fertig. Fuer das Deployment:
  export METADATA_CID=$METADATA_CID
  Pruefung: ipfs cat $METADATA_CID/metadata/1.json
EOF
}

pin_p2v() {
  node -e "require.resolve('three'); require.resolve('playwright')" 2>/dev/null \
    || { echo "ABBRUCH: three und playwright muessen im NODE_PATH liegen (Vorschauen)"; exit 1; }

  echo "[p2v 1/5] Assets bauen (GLB + three.js-Vorschau)"
  python3 tools/build_p2v.py --render

  echo "[p2v 2/5] Assets pinnen"
  ASSETS_CID="$(add_dir build/p2v/assets)"
  echo "      ASSETS_CID=$ASSETS_CID"
  printf '{\n  "assets": "%s"\n}\n' "$ASSETS_CID" > p2v/cids.json

  echo "[p2v 3/5] Metadaten bauen (strict)"
  if ! python3 tools/build_p2v.py --render --strict; then
    echo "ABBRUCH: strict-Gate nicht erfuellt (siehe [fehler] oben)."
    echo "         p2v/cids.json enthaelt bereits die Assets-CID: $ASSETS_CID"
    exit 1
  fi

  echo "[p2v 4/5] Assets-CID nach dem Neubau pruefen"
  CHECK_CID="$(hash_dir build/p2v/assets)"
  if [[ "$CHECK_CID" != "$ASSETS_CID" ]]; then
    echo "ABBRUCH: Neubau der Assets ist nicht byte-identisch ($CHECK_CID != $ASSETS_CID)."
    echo "         Die sha256-Werte in den Metadaten passen nicht zu den gepinnten Dateien."
    exit 1
  fi

  echo "[p2v 5/5] Metadaten pinnen"
  stage_dir="$(mktemp -d)"
  trap 'rm -rf "$stage_dir"' EXIT
  cp -r build/p2v/metadata build/p2v/collection.json "$stage_dir/"
  METADATA_CID="$(add_dir "$stage_dir")"
  printf '{\n  "assets": "%s",\n  "metadata": "%s"\n}\n' "$ASSETS_CID" "$METADATA_CID" > p2v/cids.json
  echo "      METADATA_CID=$METADATA_CID"

  remote_pin bdg-p2v-assets "$ASSETS_CID"
  remote_pin bdg-p2v-metadata "$METADATA_CID"

  # Deploy.s.sol mintet die IDs 1..MINT_COUNT. MINT_COUNT nur ausgeben, wenn die
  # mintbaren IDs genau dieses Praefix bilden (-1 = Luecke, z. B. 10 hold, 11 mint).
  read -r max_supply mint_count < <(python3 - <<'PY'
import json
t = json.load(open("p2v/collection.json", encoding="utf-8"))["tokens"]
ids = sorted(x["id"] for x in t if x["status"] == "mint")
print(len(t), len(ids) if ids == list(range(1, len(ids) + 1)) else -1)
PY
)
  cat <<EOF

P2V fertig. Fuer das Deployment:
EOF
  if [[ "$mint_count" -ge 0 ]]; then
    echo "  export METADATA_CID=$METADATA_CID MAX_SUPPLY=$max_supply MINT_COUNT=$mint_count"
  else
    echo "  export METADATA_CID=$METADATA_CID MAX_SUPPLY=$max_supply"
    echo "  WARNUNG: Die mintbaren IDs sind kein Praefix 1..N. Deploy.s.sol mintet 1..MINT_COUNT,"
    echo "           daher keinen MINT_COUNT setzen. Freigegebene IDs einzeln mit mint(to, id) minten."
  fi
  echo "  Pruefung: ipfs cat $METADATA_CID/metadata/1.json"
}

"pin_$stage"
