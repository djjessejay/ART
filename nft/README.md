# Blue Dimension Genesis – NFT-Kollektion

Sieben 1/1-Werke von DJ Jesse Jay. Neon-Rails, Voxel-Skylines und Signal-Gold, kuratiert aus elf Quellbildern, mit IPFS-Metadaten, ERC-2981-Royalties und einem einfrierbaren ERC-721-Contract.

## 1. Bildanalyse

Messwerte aus `tools/analyze.py` (Rohdaten in `analysis.json`). Neon Index = Anteil Pixel mit Saettigung und Helligkeit > 60 %.

| Datei | Aufloesung | Frames | Luminanz | Saettigung | Neon | Dominanz | Entscheid |
|---|---|---|---|---|---|---|---|
| 00 Neon Drive (Erstfassung) | 2848x1600 | 1 | 0.23 | 0.57 | 0.11 | #0E1220 | exclude, ersetzt durch 11 |
| 01 Bern Polka Express | 1672x941 | 1 | 0.20 | 0.88 | 0.35 | #020532 | Token 1 |
| 02 Zuerisee Dub | 1672x941 | 1 | 0.19 | 0.89 | 0.29 | #020625 | Token 2 |
| 03 Pixel Signature | 1933x813 | 1 | 0.37 | 0.82 | 0.28 | #00133D | Token 3 |
| 04 @R† Seal | 800x1280 (Screenshot) | 1 | 0.15 | 0.03 | 0.00 | #000000 | Token 4 (Crop 800x900) |
| 05 Vinyl Roots | 1672x941 | 1 | 0.17 | 0.54 | 0.02 | #0C161B | Token 5 |
| 06 97.5 | 1672x941 | 1 | 0.67 | 0.41 | 0.15 | #532F34 | Wave II, ID 9 reserviert |
| 07 Infographic 25+ | 1672x941 | 1 | 0.53 | 0.35 | 0.02 | #070C2F | exclude |
| 08 BSS Genre Router | 800x450 GIF | 80 | 0.26 | 0.66 | 0.11 | #021530 | Token 6 (animiert) |
| 09 Logo Codex | 1672x941 | 1 | 0.36 | 0.60 | 0.15 | #020A18 | Token 7 |
| 10 TwoDivision Banner | 1280x426 | 1 | 0.06 | 0.94 | 0.01 | #000A1C | Collection-Banner |
| 11 Neon Drive v2 | 2720x1536 | 1 | 0.16 | 0.91 | 0.21 | #070415 | Wave II, ID 8 (Status mint) |

Visuelle Lesart:

- Kernstil: Synthwave-Neon (Cyan/Magenta auf Nachtblau). Bern Polka Express und Zuerisee Dub haben die hoechste Leuchtdichte (35 % bzw. 29 %) und tragen die Kollektion.
- Identitaets-Achse: Pixel Signature, @R† Seal und Logo Codex. Das Logo-System (Signal Gold, Signal Cyan, Deep Blue, Charcoal) ist konsistent und als Brand-Token sinnvoll.
- Zeitachse: Vinyl Roots (Gold/Nachtblau, fotografisch) erzaehlt 1997 bis Blue Dimension und bricht bewusst mit dem Neon-Look.
- Bewegung: BSS Genre Router ist das einzige animierte Werk (80 Frames, 16 MB) und verbindet die Kollektion mit dem MusicGenreClassification-Projekt.

## 2. Rechte- und Risiko-Review

| Werk | Befund | Massnahme |
|---|---|---|
| Neon Drive | Serienfahrzeug mit erkennbarem Hersteller-Emblem und Kuehlergrill (Erstfassung) | Emblem per Inpainting entfernt, Grill- und Karosserieform blieben erkennbar. Token 8 nutzt deshalb die markenlose Neufassung v2 (Sichtpruefung, keine rechtliche Pruefung). Offen: Canva-Nutzungsbedingungen |
| 97.5 | Wasserzeichen eines KI-Tools, LR-Kuerzel und Frequenz von Radio LoRa | Wasserzeichen per Rasterversatz entfernt. Offen: Nutzungsbedingungen des Generators, schriftliche Freigabe von Radio LoRa |
| Infographic | Klarname, Namen dritter Kuenstler, Generator-Wasserzeichen | Nur Presse-Kit |
| @R† Seal | Original war Smartphone-Screenshot mit UI-Elementen, nur 800 px breit | Crop umgesetzt. Hochaufloesende Vektorfassung nachliefern. ®-Zeichen nur verwenden, wenn die Marke eingetragen ist (Swissreg/EUIPO), sonst irrefuehrend |
| BSS Genre Router | Enthaelt staatliches Hoheitszeichen (DDR-Emblem-Anmutung) und Retro-Game-Figuren | Vor Mainnet-Mint pruefen, ob einzelne Figuren bekannten Spielcharakteren entsprechen |
| Alle | KI-gestuetzt erzeugt. In CH/EU ist Urheberrechtsschutz rein maschinell erzeugter Inhalte unsicher | KI-Hinweis steht in jedem Token (`properties.ai_disclosure`, Trait "Creation"). Lizenz CC BY-NC 4.0 auf das Bild, Markenrechte vorbehalten |

## 3. Wave II

Beide Wave-II-IDs sind im Contract angelegt (`MAX_SUPPLY = 9`). Neon Drive (ID 8) ist freigegeben (Status `mint`) und wird beim Deploy mitgemintet (`MINT_COUNT = 8`). 97.5 (ID 9) bleibt reserviert und wird nicht gemintet.

Neon Drive (ID 8) nutzt die markenlose Neufassung `11-neon-drive-v2.png`, dasselbe Bild wie der P2V-Zwilling (P2V-Token 10). Die retuschierte Erstfassung bleibt als `exclude` im Manifest, weil Kuehlergrill und Karosserie weiterhin einem Serienmodell entsprachen. `tools/test_manifests.py` prueft, dass Genesis und P2V fuer jeden Zwilling dieselbe Quelle verwenden und dass Quellen mit C2PA-Herkunftsangabe unveraendert uebernommen werden.

Retusche (`tools/retouch.py`, deterministisch, Originale bleiben unveraendert):

| Werk | Operation | Ergebnis |
|---|---|---|
| Neon Drive (Erstfassung, ausgeschlossen) | OpenCV-Telea-Inpainting einer Ellipse ueber dem Motorhauben-Emblem | Emblem entfernt, Lackflaeche geschlossen. Grill und Karosserie bleiben erkennbar, deshalb ersetzt durch v2 |
| 97.5 | Noppenraster um eine Periode (47 px, automatisch ermittelt) nach unten kopiert, Helligkeitsverlauf an den Raendern angeglichen | Wasserzeichen entfernt, keine sichtbare Naht |

Freigabe-Gate: Jedes Werk fuehrt in `collection.json` eine `clearance`-Liste. `build_metadata.py` verweigert den Build, sobald ein Werk auf `mint` steht und ein Punkt nicht `done` ist.

Offene Punkte:

1. Neon Drive: Nutzungsbedingungen von Canva. Erledigt, Lesebefund in `clearance/wave2.md` (keine Rechtsberatung). Auflage: Die Herkunftsangaben der Quelle bleiben erhalten, Token 8 wird deshalb nur per `copy` aufbereitet. Der Punkt Front (Emblem, Grill, Herstellerform) ist per Sichtpruefung der Neufassung auf `done`, das ist keine rechtliche Pruefung. Token 8 hat damit keinen offenen Freigabepunkt mehr und steht seit 2026-12-31 auf `mint`.
2. 97.5: Nutzungsbedingungen und Wasserzeichen des Bildgenerators. Erledigt, Plan Google AI Pro, Lesebefund in `clearance/wave2.md` (keine Rechtsberatung).
3. 97.5 (einziger offener Punkt von Wave II): Schriftliche Freigabe von Radio LoRa fuer LR-Kuerzel und Frequenz. Entwurf der Anfrage und Befund zum Generator: `clearance/wave2.md`.

Release-Ablauf fuer ID 9: Punkte auf `done`, Status auf `mint`, `make metadata-strict`, `make pin`, dann `setBaseURI(ipfs://<neue METADATA_CID>/metadata/)` und `mint(<to>, 9)`. ID 8 ist bereits freigegeben: Wird Genesis noch nicht deployt, mintet das Deploy-Skript sie mit. `freezeMetadata()` erst nach Wave II ausfuehren, sonst ist die ID 9 ohne Metadaten eingefroren.

## 4. Architektur

```mermaid
flowchart LR
  A[assets/original] -->|analyze.py| B[analysis.json]
  A -->|prepare_assets.py<br/>crop, GIF-Poster, Banner| C[assets/clean]
  C -->|ipfs add CIDv1| D[(IMAGES_CID)]
  B --> E[build_metadata.py --strict]
  D --> E
  F[collection.json<br/>Kuration + Traits] --> E
  E --> G[build/metadata/1..8.json<br/>build/collection.json]
  G -->|ipfs add CIDv1| H[(METADATA_CID)]
  H --> I[Deploy.s.sol<br/>Ledger-Signatur]
  I --> J[BlueDimensionGenesis<br/>ERC-721 + ERC-2981 + EIP-4906]
  J -->|freezeMetadata| K[PermanentURI]
```

Contract `contracts/src/BlueDimensionGenesis.sol`:

- ERC-721 (OpenZeppelin 5.1), feste Maximalmenge (9), IDs 1..9, jede ID genau einmal.
- Nur Owner mintet, kein Public Mint, kein Ether im Contract, keine Withdraw-Logik als Angriffsflaeche.
- Ownable2Step gegen Fehltransfer der Ownership.
- ERC-2981 Royalties, Standard 7.5 %, harte Obergrenze 10 %.
- `setBaseURI` / `setContractURI` bis `freezeMetadata()`, danach unveraenderlich, `PermanentURI`-Events fuer Marktplaetze.
- `contractURI()` fuer Collection-Name, Banner und Royalty-Anzeige.
- Name und Symbol kommen aus dem Konstruktor. Derselbe Bytecode traegt Genesis (BDG) und P2V (BDP2V), `Deploy.s.sol` hat keine Standardwerte fuer Name, Menge und Royalty.

## 5. Pipeline

Den Weg bis zum Mainnet beschreibt [DEPLOY.md](DEPLOY.md) (Gates pro Schritt, Probelauf auf anvil, Verifikation, Ownership, Freeze, Fehlerbilder).

```bash
cd nft
make analyze            # Bildanalyse
make retouch            # Wave-II-Retusche (opencv-python-headless)
make metadata           # Assets + Metadaten mit Platzhalter-CID (Review)
make test               # forge test (Unit, Fuzz, Deploy-Skript)
make test-tools         # Tests von preflight, verify_deploy und den Manifesten (nur Standardbibliothek)
make e2e-local          # Probelauf: Deploy-Skript, preflight, verify_deploy auf lokaler anvil-Kette (ohne Schluessel)
make preflight          # Bereitschaftsbericht beider Kollektionen + Export-Block fuer Deploy.s.sol
make pin                # Kubo lokal, beide Kollektionen: cids.json und p2v/cids.json
make pin-genesis        # nur Genesis: IMAGES_CID, dann METADATA_CID
make pin-p2v            # nur P2V: ASSETS_CID, dann METADATA_CID (node + three + playwright)
export OWNER=0x...  MINT_TO=0x...
make deploy-testnet COLLECTION=p2v   # Base Sepolia, Ledger; Name, CID, Menge, Royalty aus preflight
export ETH_RPC_URL=$BASE_SEPOLIA_RPC_URL
make verify-deploy COLLECTION=p2v NFT=0x... ARGS="--minted all --holder $MINT_TO"   # nur lesend: Chain, Name, Royalty, CID, reservierte IDs
```

Mainnet erst nach: `make metadata-strict` gruen, Testnet-Mint auf Marktplatz-Testumgebung visuell geprueft, Freeze bewusst ausgefuehrt.

Sicherheitsregeln:

- Kubo-API nur auf 127.0.0.1 (`pin.sh` bricht sonst ab). Kein oeffentlicher Port 5001.
- Kein Private Key in `.env` oder CI. Signatur nur per Ledger (`--ledger`) oder verschluesseltem Keystore (`cast wallet import`).
- `fee_recipient` in `collection.json` und `p2v/collection.json` vor dem Strict-Build setzen (aktuell Platzhalter `0x1111...1111`, Strict-Build schlaegt bewusst fehl).
- `pin.sh p2v` schreibt die Assets-CID nach `p2v/cids.json`, bevor das Strict-Gate prueft. Steht noch der Platzhalter, bricht Stufe 3 ab, die Assets-CID bleibt erhalten. Nach dem Neubau wird die Assets-CID erneut berechnet und muss identisch sein, sonst passen die sha256-Werte der Metadaten nicht zu den gepinnten Dateien.

## 6. Verifikation

| Pruefung | Ergebnis |
|---|---|
| solc 0.8.26, Optimizer 200 | kompiliert ohne Warnungen, Runtime 6 696 Bytes (EIP-170 Limit 24 576) |
| EVM-Smoke-Test (15 Faelle: Mint, ID-Grenzen, Doppel-Mint, Zugriff, Royalty, Interfaces, Freeze, 2-Step-Owner) | 15/15 bestanden |
| Foundry-Suite `contracts/test` inkl. Fuzz (1024 Runs): 13 Contract-Tests, dazu `Deploy.t.sol` mit acht Szenarien (P2V mit zwoelf IDs, Genesis mit reservierten IDs, Platzhalter-Adresse, MINT_COUNT-Grenzen, Royalty-Obergrenze) | laeuft in CI (`.github/workflows/nft.yml`) |
| `tools/test_preflight.py` (26 Tests: Gates, Konstanten gegen Build-Skripte und Contract, Variablen von `Deploy.s.sol`, veraltete Exporte, die `forge`-Snippets aus `DEPLOY.md` mit Forge-Attrappe) | laeuft in CI, Job `metadata` |
| `tools/test_verify_deploy.py` (36 Tests: Pruefungen gegen eine nachgebildete Kette, Parser gegen aufgezeichnete `cast`-Ausgaben, RPC-URL nie in argv oder Meldungen, Konstanten gegen Contract und Foundry-Test) | laeuft in CI, Job `metadata` |
| `tools/test_manifests.py` (7 Tests: Genesis und P2V verwenden fuer jeden Zwilling dieselbe Quelle, reservierte Quellen existieren und sind analysiert, Retuschen sind aus einem vorhandenen Original reproduzierbar, ausgeschlossene Werke kehren nicht ueber einen anderen Token zurueck, Quellen mit C2PA-Herkunftsangabe werden nur unveraendert uebernommen) | laeuft in CI, Job `metadata` |
| `tools/e2e_local.sh`: beide Kollektionen per `Deploy.s.sol` auf anvil deployen, mit `verify_deploy` pruefen, Fehlerfaelle (gemintete reservierte ID, falsche Chain-ID, falsches Manifest, offener Owner-Wechsel) | laeuft in CI, Job `contracts`; lokal einmal mit Foundry 1.5.1 bestanden |
| `build_metadata.py --strict` | schlaegt erwartungsgemaess fehl, bis CID und Royalty-Empfaenger gesetzt sind |
