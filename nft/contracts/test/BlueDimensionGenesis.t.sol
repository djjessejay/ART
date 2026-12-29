// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {BlueDimensionGenesis} from "../src/BlueDimensionGenesis.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";

contract BlueDimensionGenesisTest is Test {
    BlueDimensionGenesis nft;
    address owner = makeAddr("owner");
    address royalty = makeAddr("royalty");
    address collector = makeAddr("collector");
    address attacker = makeAddr("attacker");

    string constant BASE = "ipfs://bafyMETA/";
    string constant CURI = "ipfs://bafyMETA/collection.json";

    function setUp() public {
        nft = new BlueDimensionGenesis(owner, "Blue Dimension Genesis", "BDG", 7, BASE, CURI, royalty, 750);
    }

    function test_NameAndSymbolComeFromConstructor() public {
        assertEq(nft.name(), "Blue Dimension Genesis");
        assertEq(nft.symbol(), "BDG");
        BlueDimensionGenesis p2v =
            new BlueDimensionGenesis(owner, "Blue Dimension P2V", "BDP2V", 12, BASE, CURI, royalty, 750);
        assertEq(p2v.name(), "Blue Dimension P2V");
        assertEq(p2v.symbol(), "BDP2V");
        assertEq(p2v.MAX_SUPPLY(), 12);
    }

    function test_RevertWhen_EmptyNameOrSymbol() public {
        vm.expectRevert(BlueDimensionGenesis.EmptyName.selector);
        new BlueDimensionGenesis(owner, "", "BDG", 7, BASE, CURI, royalty, 750);
        vm.expectRevert(BlueDimensionGenesis.EmptyName.selector);
        new BlueDimensionGenesis(owner, "Blue Dimension Genesis", "", 7, BASE, CURI, royalty, 750);
    }

    function test_Metadata() public {
        vm.prank(owner);
        nft.mint(collector, 1);
        assertEq(nft.tokenURI(1), "ipfs://bafyMETA/1.json");
        assertEq(nft.contractURI(), CURI);
        assertEq(nft.ownerOf(1), collector);
        assertEq(nft.totalSupply(), 1);
    }

    function test_MintBatchAllSeven() public {
        uint256[] memory ids = new uint256[](7);
        for (uint256 i; i < 7; ++i) ids[i] = i + 1;
        vm.prank(owner);
        nft.mintBatch(owner, ids);
        assertEq(nft.totalSupply(), 7);
        assertEq(nft.balanceOf(owner), 7);
    }

    function test_RevertWhen_IdOutOfRange() public {
        vm.startPrank(owner);
        vm.expectRevert(abi.encodeWithSelector(BlueDimensionGenesis.InvalidTokenId.selector, 0));
        nft.mint(collector, 0);
        vm.expectRevert(abi.encodeWithSelector(BlueDimensionGenesis.InvalidTokenId.selector, 8));
        nft.mint(collector, 8);
        vm.stopPrank();
    }

    function test_RevertWhen_DoubleMint() public {
        vm.startPrank(owner);
        nft.mint(collector, 3);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InvalidSender.selector, address(0)));
        nft.mint(collector, 3);
        vm.stopPrank();
    }

    function test_RevertWhen_NonOwnerMints() public {
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, attacker));
        nft.mint(attacker, 1);
    }

    function test_Royalty() public view {
        (address recv, uint256 amount) = nft.royaltyInfo(1, 1 ether);
        assertEq(recv, royalty);
        assertEq(amount, 0.075 ether);
    }

    function test_RevertWhen_RoyaltyTooHigh() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(BlueDimensionGenesis.RoyaltyTooHigh.selector, uint96(1001)));
        nft.setDefaultRoyalty(royalty, 1001);
    }

    function test_FreezeLocksMetadata() public {
        vm.startPrank(owner);
        nft.setBaseURI("ipfs://bafyNEW/");
        nft.freezeMetadata();
        assertTrue(nft.metadataFrozen());
        vm.expectRevert(BlueDimensionGenesis.MetadataIsFrozen.selector);
        nft.setBaseURI("ipfs://bafyEVIL/");
        vm.expectRevert(BlueDimensionGenesis.MetadataIsFrozen.selector);
        nft.setContractURI("ipfs://bafyEVIL/c.json");
        vm.stopPrank();
    }

    function test_SupportsInterfaces() public view {
        assertTrue(nft.supportsInterface(0x80ac58cd)); // ERC-721
        assertTrue(nft.supportsInterface(0x2a55205a)); // ERC-2981
        assertTrue(nft.supportsInterface(0x49064906)); // EIP-4906
    }

    /// tools/verify_deploy.py nutzt dieselben Konstanten (ERC-165-IDs und den Revert-Selector von ownerOf
    /// bei nicht gemintetem Token). tools/test_verify_deploy.py prueft, dass die Werte hier stehen.
    function test_VerifierConstants() public pure {
        assertTrue(type(IERC721).interfaceId == bytes4(0x80ac58cd));
        assertTrue(type(IERC2981).interfaceId == bytes4(0x2a55205a));
        assertTrue(IERC721Errors.ERC721NonexistentToken.selector == bytes4(0x7e273289));
    }

    function test_TwoStepOwnership() public {
        vm.prank(owner);
        nft.transferOwnership(collector);
        assertEq(nft.owner(), owner);
        vm.prank(collector);
        nft.acceptOwnership();
        assertEq(nft.owner(), collector);
    }

    function testFuzz_OnlyValidIds(uint256 id) public {
        vm.prank(owner);
        if (id == 0 || id > 7) {
            vm.expectRevert(abi.encodeWithSelector(BlueDimensionGenesis.InvalidTokenId.selector, id));
            nft.mint(collector, id);
        } else {
            nft.mint(collector, id);
            assertEq(nft.ownerOf(id), collector);
        }
    }
}
