# Deploy-Runbook

Weg von den Manifesten bis zum gemintetem, eingefrorenem Contract, fuer beide Kollektionen:

| Kollektion | Manifest | CIDs | Name / Symbol (on-chain) |
|---|---|---|---|
| Genesis | `collection.json` | `cids.json` (`images`, `metadata`) | Blue Dimension Genesis / BDG |
| P2V | `p2v/collection.json` | `p2v/cids.json` (`assets`, `metadata`) | Blue Dimension P2V / BDP2V |

Beide nutzen denselben Bytecode (`BlueDimensionGenesis`). Name und Symbol kommen aus dem Konstruktor und muessen zu `collection.name` und `collection.symbol` im Manifest passen, weil Marktplaetze `name()` von der Chain lesen. `make preflight` und `make deploy-testnet` lesen beides aus dem Manifest, nicht aus dem Kopf.

```mermaid
flowchart LR
  P0[make preflight<br/>Blocker lesen] --> P1[Royalty-Adresse<br/>eintragen, PR]
  P1 --> P2[make pin<br/>lokale Kubo-Node]
  P2 --> P3[make preflight<br/>BEREIT]
  P3 --> P4[forge script<br/>Simulation]
  P4 --> P5[make deploy-testnet<br/>Base Sepolia]
  P5 --> P6[Verifikation<br/>cast + Marktplatz-Test]
  P6 --> P7[Mainnet<br/>Base, manuell]
  P7 --> P8[Verifikation]
  P8 --> P9[Ownership an Multisig]
  P9 --> P10[freezeMetadata]
```

Jeder Schritt hat ein Gate. Erst weitergehen, wenn es gruen ist.

## 0. Stand pruefen

```bash
cd nft
make preflight
```

Der Bericht nennt pro Kollektion Blocker, Warnungen, Mengen und die Freigaben, die auf eigene Verantwortung (`accepted`) stehen. Exit-Code 0 heisst: beide Kollektionen bereit. Mit `python3 tools/preflight.py p2v --env` kommt nur der Export-Block, und nur wenn nichts blockiert.

Typische Blocker: Platzhalter-Royalty-Adresse (`0x1111...1111`), fehlende oder fehlerhafte `cids.json`, offene Freigaben, Luecken in den Token-IDs, Royalty ueber 10 %.

## 1. Royalty-Empfaenger festlegen

`fee_recipient` in `collection.json` und `p2v/collection.json` ersetzen, eigener PR. Beachten:

- Adresse auf der Zielchain kontrollieren. Eine Contract-Wallet (Safe) hat auf verschiedenen Chains nicht automatisch denselben Besitzer.
- Hardware-Wallet oder Multisig, nicht die Hot-Wallet.
- Pruefsumme gegenpruefen: `cast to-check-sum-address 0x...` und mit der eingetragenen Adresse vergleichen. `preflight` prueft nur das Format (0x plus 40 Hex), nicht EIP-55.
- Die CIDs haengen von dieser Adresse ab (`collection.json` wird mitgepinnt). Deshalb erst die Adresse, dann `make pin`. Ein Pin mit Platzhalter ist wertlos.

## 2. Pinnen

Voraussetzung: Kubo-Node lokal, API nur auf `127.0.0.1:5001` (das Skript bricht sonst ab). Fuer P2V zusaetzlich `node` mit `three` und `playwright` im `NODE_PATH`.

```bash
make pin                 # beide Kollektionen, oder: make pin-genesis | make pin-p2v
```

Das Skript baut mit dem Strict-Gate, rechnet bei P2V die Assets-CID nach dem Neubau erneut (muss byte-identisch sein), schreibt `cids.json` und `p2v/cids.json` und endet mit dem Bereitschaftsbericht. Die beiden `cids.json` committen (eigener PR).

Vor dem Mainnet-Deploy zweiten Pin anlegen, sonst haengt die Verfuegbarkeit an einer einzigen Node:

```bash
export IPFS_REMOTE_SERVICE=<name aus: ipfs pin remote service ls>
make pin
```

Gegenprobe von aussen: `curl -sI https://ipfs.io/ipfs/<METADATA_CID>/collection.json` (Lesezugriff ueber ein Gateway, kein Zugriff auf die eigene API).

## 3. Simulation ohne Broadcast

```bash
cd contracts
export OWNER=0x...      # Ledger-Adresse
export MINT_TO=0x...    # Empfaenger der Mints. Nicht setzen (unset MINT_TO) fuer Deploy ohne Mint
blk="$(python3 ../tools/preflight.py p2v --env)" \
  && eval "$(printf '%s\n' "$blk" | grep -v '<setzen')" \
  && forge script script/Deploy.s.sol --sender "$OWNER"
```

Die Kette ist Absicht: Bei blockiertem Preflight liefert `--env` keinen Block und Exit 1, `eval` einer leeren Ausgabe waere dagegen erfolgreich, und `forge` liefe mit veralteten Exporten einer frueheren Kollektion weiter. Deshalb den Exit-Status vor dem `eval` pruefen und nie `eval "$(... --env)"` allein verwenden.

Ohne `--broadcast` laeuft alles in einer lokalen EVM. Die Ausgabe nennt Contract-Adresse, Name, Symbol, `baseURI` und `contractURI`. Name und Symbol gegen die Tabelle oben pruefen.

## 4. Testnet (Base Sepolia)

```bash
export BASE_SEPOLIA_RPC_URL=... BASESCAN_API_KEY=...
export OWNER=0x...  MINT_TO=0x...
make deploy-testnet COLLECTION=p2v      # oder genesis
```

Das Ziel liest NAME, SYMBOL, METADATA_CID, MAX_SUPPLY, ROYALTY_RECEIVER, ROYALTY_BPS und MINT_COUNT aus `preflight --env`, ueberschreibt dabei bereits exportierte Werte und bricht ab, solange etwas blockiert. Signatur per Ledger, nie per Klartext-Key in `.env`.

Verifikation (Adresse aus der Deploy-Ausgabe):

```bash
export NFT=0x...  RPC=$BASE_SEPOLIA_RPC_URL
cast call $NFT "name()(string)" --rpc-url $RPC
cast call $NFT "symbol()(string)" --rpc-url $RPC
cast call $NFT "MAX_SUPPLY()(uint256)" --rpc-url $RPC
cast call $NFT "totalSupply()(uint256)" --rpc-url $RPC
cast call $NFT "owner()(address)" --rpc-url $RPC
cast call $NFT "tokenURI(uint256)(string)" 1 --rpc-url $RPC
cast call $NFT "contractURI()(string)" --rpc-url $RPC
cast call $NFT "royaltyInfo(uint256,uint256)(address,uint256)" 1 10000 --rpc-url $RPC   # erwartet: Empfaenger, 750
```

Danach Marktplatz-Testumgebung: Bild bzw. GLB und Vorschau laden, Traits, Collection-Banner, Royalty-Anzeige, Name und Symbol.

## 5. Mainnet (Base)

Manuell, nicht ueber `make`. Es gibt bewusst kein Mainnet-Ziel.

- Chain-ID 8453 am Ledger-Display pruefen, nicht nur im Terminal.
- Dieselben Variablen wie auf dem Testnet (`BASE_RPC_URL` statt `BASE_SEPOLIA_RPC_URL`), Aufruf:

  ```bash
  cd contracts
  export OWNER=0x...  MINT_TO=0x...      # MINT_TO weglassen fuer Deploy ohne Mint
  # p2v oder genesis; kein Kommentar hinter dem Backslash, sonst bricht die Zeilenfortsetzung
  blk="$(python3 ../tools/preflight.py p2v --env)" \
    && eval "$(printf '%s\n' "$blk" | grep -v '<setzen')" \
    && [ -n "$OWNER" ] \
    && forge script script/Deploy.s.sol --rpc-url base --ledger --sender "$OWNER" --broadcast --verify
  ```

  Bricht `preflight` ab, laeuft `forge` nicht. Das gilt auch, wenn vom Testnet-Lauf noch NAME, METADATA_CID und weitere Werte exportiert sind.

- Reihenfolge: Simulation (Schritt 3 mit `--rpc-url base`), Deploy, Verifikation wie in Schritt 4, Quellcode auf Basescan verifiziert.
- Genesis deployt MAX_SUPPLY 9 und mintet 1..7. Die IDs 8 und 9 bleiben reserviert (Wave II, siehe README Abschnitt 3).

## 6. Ownership und Freeze

1. Ownership an eine Multisig uebertragen (Ownable2Step): `transferOwnership(<safe>)`, danach `acceptOwnership()` aus dem Safe. Erst nach dem Accept ist der Wechsel vollzogen.
2. `freezeMetadata()` ist irreversibel. Danach sind `baseURI` und `contractURI` fuer immer fest, und `PermanentURI` wird fuer jede ID von 1 bis MAX_SUPPLY emittiert.
   - P2V: nach dem Mint aller zwoelf Token und erfolgreicher Verifikation.
   - Genesis: erst nachdem Wave II (IDs 8 und 9) fertig ist, sonst sind diese IDs ohne Metadaten eingefroren.
3. Ein Royalty-Wechsel bleibt auch nach dem Freeze moeglich (`setDefaultRoyalty`, Obergrenze 10 %).

## Variablen von Deploy.s.sol

Alle ausser MINT_TO und MINT_COUNT sind Pflicht. Es gibt keine Standardwerte: ein vergessener Wert bricht den Lauf ab, statt still die falsche Kollektion zu deployen.

| Variable | Quelle | Bedeutung |
|---|---|---|
| OWNER | du | Ledger-Adresse, Deployer und erster Owner |
| NAME, SYMBOL | Manifest `collection` | on-chain `name()` und `symbol()` |
| METADATA_CID | `cids.json` / `p2v/cids.json` | Wurzel von `metadata/` und `collection.json` |
| MAX_SUPPLY | Manifest: Anzahl mint plus hold | IDs 1..MAX_SUPPLY existieren im Contract |
| ROYALTY_RECEIVER | Manifest `fee_recipient` | Platzhalter und Nulladresse lehnt das Skript ab |
| ROYALTY_BPS | Manifest `seller_fee_basis_points` | 750 gleich 7,5 %, Contract-Obergrenze 1000 |
| MINT_TO | du, optional | Empfaenger. Gesetzt: mintet die IDs 1..MINT_COUNT |
| MINT_COUNT | `preflight`, Pflicht mit MINT_TO | nur bei lueckenlosem Praefix der mintbaren IDs |

Sind die mintbaren IDs kein Praefix 1..N (zum Beispiel 1 bis 7 und 9 mit 8 auf hold), setzt der Export-Block `MINT_TO` und `MINT_COUNT` per `unset` zurueck, damit auch veraltete Exporte einer frueheren Kollektion nicht greifen und keine gehaltene ID gemintet wird. Dann ohne MINT_TO deployen und die IDs einzeln mit `mint(to, id)` minten.

## Fehlerbilder

| Symptom | Ursache | Abhilfe |
|---|---|---|
| `fee_recipient ist noch der Platzhalter` | Adresse nicht eingetragen | Schritt 1, danach neu pinnen |
| `cids.json fehlt` oder `keine CIDv1` | noch nicht gepinnt, oder Datei nicht committet | Schritt 2 |
| `Freigabe offen: ...` | Token auf `mint`, Punkt nicht `done` (P2V: oder `accepted`) | Punkt klaeren oder bewusst als `accepted` mit Namen und Datum eintragen |
| `ROYALTY_RECEIVER ist Platzhalter` im Skript | Export von Hand mit der Platzhalter-Adresse | `preflight --env` nutzen |
| Marktplatz zeigt falschen Namen | on-chain `name()` weicht vom Manifest ab | Contract neu deployen, solange nichts gemintet ist. Der Name ist nach dem Deploy fest |
| Metadaten zeigen ins Leere | CID nicht erreichbar, nur lokal gepinnt | zweiten Pin anlegen (Schritt 2), `setBaseURI` auf die neue CID, solange nicht eingefroren |
| falsche CID deployt | veralteter Export | `setBaseURI(ipfs://<neue CID>/metadata/)` und `setContractURI`, solange nicht eingefroren |

## Teststand

- In CI: Contract (Name, Symbol, Mint, Royalty, Freeze, Ownership), Deploy-Skript in der Simulation fuer beide Kollektionen inklusive der Abbruchfaelle, `preflight` (Gates, Konstanten, Variablen des Skripts, Export-Block gegen veraltete Exporte) und die `forge`-Snippets dieses Runbooks mit einer Forge-Attrappe (Abbruch bei blockiertem Preflight, Ersetzen alter Exporte).
- Einmalig von Hand, nicht in CI: `pin.sh` beider Stufen mit einer Kubo-Attrappe und einer Test-Adresse (Assets-CID nach Neubau identisch), `make deploy-testnet` mit Forge-Attrappe, Export-Block aus `preflight` direkt in `Deploy.s.sol`.
- Nicht getestet: echte Kubo-Node, Testnet-Deploy, Basescan-Verifikation, Marktplatz-Darstellung. Diese Punkte entstehen erst durch deine ersten Laeufe.
- Rechtliche Vorbehalte (Freigaben auf eigene Verantwortung bei P2V-Token 10 bis 12, Wappenschutz, Radio-LoRa-Logo) stehen im Bericht von `make preflight` und im README, Abschnitt 2. Sie sind nicht rechtlich geprueft.
