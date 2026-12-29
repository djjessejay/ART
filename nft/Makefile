.PHONY: all retouch analyze assets metadata metadata-strict test test-tools e2e-local preflight pin pin-genesis pin-p2v deploy-testnet verify-deploy clean

PY ?= python3

all: analyze assets metadata

retouch:            ## Wave-II-Retusche -> assets/retouched
	$(PY) tools/retouch.py

analyze:            ## Bildanalyse -> analysis.json
	$(PY) tools/analyze.py

assets:             ## Mint-Assets (Crop, GIF-Poster, Banner) -> assets/clean
	$(PY) tools/prepare_assets.py

metadata: assets    ## ERC-721 Metadaten (Platzhalter-CID erlaubt)
	$(PY) tools/build_metadata.py

metadata-strict: assets  ## Gate fuer Mainnet: keine Platzhalter
	$(PY) tools/build_metadata.py --strict

test:               ## Foundry-Tests inkl. Fuzzing und Deploy-Skript
	cd contracts && forge test -vv

test-tools:         ## Tests der Hilfswerkzeuge (preflight, verify_deploy), nur Standardbibliothek
	$(PY) -m unittest discover -s tools -p "test_*.py" -v

e2e-local:          ## Deploy-Skript, preflight und verify_deploy gegen eine lokale anvil-Kette (forge, cast, anvil im PATH)
	bash tools/e2e_local.sh

preflight:          ## Bereitschaftsbericht beider Kollektionen + Export-Block fuer Deploy.s.sol
	$(PY) tools/preflight.py all

pin:                ## Zwei-Stufen-Pinning beider Kollektionen ueber lokale Kubo-Node
	bash tools/pin.sh all

pin-genesis:        ## nur Genesis -> cids.json
	bash tools/pin.sh genesis

pin-p2v:            ## nur P2V -> p2v/cids.json (braucht node + three + playwright)
	bash tools/pin.sh p2v

# Nutzung: make deploy-testnet COLLECTION=genesis|p2v   (OWNER und optional MINT_TO im Environment)
# NAME, SYMBOL, METADATA_CID, MAX_SUPPLY, ROYALTY_* und MINT_COUNT kommen aus den Manifesten und
# cids.json (preflight --env); der Lauf bricht ab, solange preflight blockiert. Bereits exportierte
# Werte dieser Variablen werden bewusst ueberschrieben, damit keine veralteten CIDs durchrutschen.
deploy-testnet:     ## Base Sepolia, Signatur per Ledger, Werte aus preflight
	@test -n "$(COLLECTION)" || { echo "COLLECTION=genesis|p2v setzen"; exit 2; }
	@set -e; \
	  blk="$$($(PY) tools/preflight.py $(COLLECTION) --env)"; \
	  eval "$$(printf '%s\n' "$$blk" | grep -v '<setzen')"; \
	  [ -n "$$OWNER" ] || { echo "OWNER (Ledger-Adresse) im Environment setzen"; exit 2; }; \
	  cd contracts && forge script script/Deploy.s.sol --rpc-url base_sepolia --ledger --sender "$$OWNER" --broadcast --verify

# Nutzung: ETH_RPC_URL=... make verify-deploy COLLECTION=genesis|p2v NFT=0x... [CHAIN_ID=84532] [ARGS="--minted all"]
# Die RPC-URL kommt aus ETH_RPC_URL (kann einen Key enthalten) und steht nie in argv. CHAIN_ID ist
# standardmaessig Base Sepolia (84532): wer eine Mainnet-URL nutzt, ohne CHAIN_ID=8453 zu setzen,
# bekommt einen Fehlschlag statt einer falschen Entwarnung. Mainnet: tools/verify_deploy.py direkt (DEPLOY.md).
CHAIN_ID ?= 84532
verify-deploy:      ## Deployten Contract gegen Manifest und cids.json pruefen (nur lesend)
	@test -n "$(COLLECTION)" && test -n "$(NFT)" || { echo "COLLECTION=genesis|p2v und NFT=0x... setzen"; exit 2; }
	@$(PY) tools/verify_deploy.py $(COLLECTION) --address "$(NFT)" --chain-id $(CHAIN_ID) $(ARGS)

clean:
	rm -rf build assets/clean contracts/out contracts/cache
