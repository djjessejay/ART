// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {BlueDimensionGenesis} from "../src/BlueDimensionGenesis.sol";

/// Deployment ueber Hardware-Wallet oder Keystore, nie mit Klartext-Private-Key:
///   forge script script/Deploy.s.sol --rpc-url $RPC_URL --ledger --sender $OWNER --broadcast --verify
///
/// Gilt fuer beide Kollektionen (Genesis und P2V). Es gibt bewusst keine Standardwerte fuer
/// Name, Symbol, Menge und Royalty: ein vergessener Wert wuerde sonst still eine falsche
/// Kollektion deployen. `make preflight` und `tools/pin.sh` geben den fertigen Export-Block aus.
///
/// Pflicht:  OWNER, NAME, SYMBOL, METADATA_CID, MAX_SUPPLY, ROYALTY_RECEIVER, ROYALTY_BPS
/// Optional: MINT_TO (Empfaenger). Mit MINT_TO ist MINT_COUNT Pflicht und mintet die IDs 1..MINT_COUNT.
contract Deploy is Script {
    function run() external returns (BlueDimensionGenesis nft) {
        address owner = vm.envAddress("OWNER");
        string memory name = vm.envString("NAME");
        string memory symbol = vm.envString("SYMBOL");
        string memory cid = vm.envString("METADATA_CID");
        uint256 maxSupply = vm.envUint("MAX_SUPPLY");
        address royaltyReceiver = vm.envAddress("ROYALTY_RECEIVER");
        uint256 bpsRaw = vm.envUint("ROYALTY_BPS");
        address mintTo = vm.envOr("MINT_TO", address(0));

        require(maxSupply > 0, "MAX_SUPPLY == 0");
        require(bpsRaw <= type(uint96).max, "ROYALTY_BPS > uint96");
        require(owner != address(0) && royaltyReceiver != address(0), "Nulladresse");
        require(royaltyReceiver != address(0x1111111111111111111111111111111111111111), "ROYALTY_RECEIVER ist Platzhalter");

        uint96 bps = uint96(bpsRaw);
        uint256 mintCount;
        if (mintTo != address(0)) {
            mintCount = vm.envUint("MINT_COUNT");
            require(mintCount > 0 && mintCount <= maxSupply, "MINT_COUNT ausserhalb 1..MAX_SUPPLY");
        }
        string memory base = string.concat("ipfs://", cid, "/metadata/");
        string memory curi = string.concat("ipfs://", cid, "/collection.json");

        vm.startBroadcast(owner);
        nft = new BlueDimensionGenesis(owner, name, symbol, maxSupply, base, curi, royaltyReceiver, bps);
        if (mintTo != address(0)) {
            uint256[] memory ids = new uint256[](mintCount);
            for (uint256 i; i < mintCount; ++i) ids[i] = i + 1;
            nft.mintBatch(mintTo, ids);
        }
        vm.stopBroadcast();

        console2.log("Contract:", address(nft));
        console2.log("name / symbol:", name, symbol);
        console2.log("baseURI:", base);
        console2.log("contractURI:", curi);
    }
}
