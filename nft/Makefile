.PHONY: all retouch analyze assets metadata metadata-strict test test-tools preflight pin pin-genesis pin-p2v deploy-testnet clean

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

test-tools:         ## Tests der Hilfswerkzeuge (preflight), nur Standardbibliothek
	$(PY) -m unittest discover -s tools -p "test_preflight.py" -v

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

clean:
	rm -rf build assets/clean contracts/out contracts/cache
