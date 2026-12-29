// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {BlueDimensionGenesis} from "../src/BlueDimensionGenesis.sol";

/// Prueft das Deploy-Skript mit den Export-Bloecken beider Kollektionen.
///
/// vm.setEnv veraendert die Umgebung des ganzen Prozesses, und Forge fuehrt Testfunktionen
/// parallel aus. Alle Szenarien laufen deshalb sequenziell in EINER Funktion, und jedes
/// Szenario setzt die Umgebung vollstaendig neu. Weitere Tests, die Env-Variablen setzen,
/// gehoeren ebenfalls hierher und nicht in eine eigene Funktion.
contract DeployTest is Test {
    address owner = makeAddr("owner");
    address royalty = makeAddr("royalty");
    address collector = makeAddr("collector");
    address constant PLACEHOLDER = address(0x1111111111111111111111111111111111111111);

    /// Voller, gueltiger Export-Block der P2V-Kollektion (12 von 12 mintbar).
    function _p2vEnv() internal {
        vm.setEnv("OWNER", vm.toString(owner));
        vm.setEnv("NAME", "Blue Dimension P2V");
        vm.setEnv("SYMBOL", "BDP2V");
        vm.setEnv("METADATA_CID", "bafyMETA");
        vm.setEnv("MAX_SUPPLY", "12");
        vm.setEnv("ROYALTY_RECEIVER", vm.toString(royalty));
        vm.setEnv("ROYALTY_BPS", "750");
        vm.setEnv("MINT_TO", vm.toString(collector));
        vm.setEnv("MINT_COUNT", "12");
    }

    function test_DeployScenarios() public {
        // 1. P2V: alle zwoelf IDs, Name und Symbol des Manifests
        _p2vEnv();
        BlueDimensionGenesis p2v = new Deploy().run();
        assertEq(p2v.name(), "Blue Dimension P2V");
        assertEq(p2v.symbol(), "BDP2V");
        assertEq(p2v.MAX_SUPPLY(), 12);
        assertEq(p2v.totalSupply(), 12);
        assertEq(p2v.ownerOf(12), collector);
        assertEq(p2v.owner(), owner);
        assertEq(p2v.tokenURI(12), "ipfs://bafyMETA/metadata/12.json");
        assertEq(p2v.contractURI(), "ipfs://bafyMETA/collection.json");
        (address recv, uint256 amount) = p2v.royaltyInfo(1, 1 ether);
        assertEq(recv, royalty);
        assertEq(amount, 0.075 ether);

        // 2. Genesis: 9 IDs im Contract, nur 1..7 gemintet, 8 und 9 reserviert
        _p2vEnv();
        vm.setEnv("NAME", "Blue Dimension Genesis");
        vm.setEnv("SYMBOL", "BDG");
        vm.setEnv("MAX_SUPPLY", "9");
        vm.setEnv("MINT_COUNT", "7");
        BlueDimensionGenesis genesis = new Deploy().run();
        assertEq(genesis.name(), "Blue Dimension Genesis");
        assertEq(genesis.MAX_SUPPLY(), 9);
        assertEq(genesis.totalSupply(), 7);
        vm.expectRevert();
        genesis.ownerOf(8);

        // 3. ohne MINT_TO wird nichts gemintet (MINT_COUNT darf dann fehlen)
        _p2vEnv();
        vm.setEnv("MINT_TO", vm.toString(address(0)));
        assertEq(new Deploy().run().totalSupply(), 0);

        // 4. Platzhalter-Royalty-Empfaenger wird abgelehnt
        _p2vEnv();
        vm.setEnv("ROYALTY_RECEIVER", vm.toString(PLACEHOLDER));
        Deploy d4 = new Deploy();
        vm.expectRevert(bytes("ROYALTY_RECEIVER ist Platzhalter"));
        d4.run();

        // 5. MINT_COUNT groesser als MAX_SUPPLY
        _p2vEnv();
        vm.setEnv("MINT_COUNT", "13");
        Deploy d5 = new Deploy();
        vm.expectRevert(bytes("MINT_COUNT ausserhalb 1..MAX_SUPPLY"));
        d5.run();

        // 6. MINT_COUNT == 0 mit gesetztem MINT_TO
        _p2vEnv();
        vm.setEnv("MINT_COUNT", "0");
        Deploy d6 = new Deploy();
        vm.expectRevert(bytes("MINT_COUNT ausserhalb 1..MAX_SUPPLY"));
        d6.run();

        // 7. ROYALTY_BPS ueber uint96 wuerde beim Cast abgeschnitten
        _p2vEnv();
        vm.setEnv("ROYALTY_BPS", vm.toString(uint256(type(uint96).max) + 1));
        Deploy d7 = new Deploy();
        vm.expectRevert(bytes("ROYALTY_BPS > uint96"));
        d7.run();

        // 8. ROYALTY_BPS ueber der Contract-Obergrenze (10 %) revertiert im Konstruktor.
        //    Muss das letzte Szenario bleiben: der Revert passiert bei aktivem Broadcast,
        //    und ein weiteres run() in derselben Funktion scheitert dann an startBroadcast.
        _p2vEnv();
        vm.setEnv("ROYALTY_BPS", "1001");
        Deploy d8 = new Deploy();
        vm.expectRevert(abi.encodeWithSelector(BlueDimensionGenesis.RoyaltyTooHigh.selector, uint96(1001)));
        d8.run();
    }
}
