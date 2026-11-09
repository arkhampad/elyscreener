// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {EsLauncher, IV3PositionManager, IWrappedNative} from "../src/EsLauncher.sol";
import {EsCoin} from "../src/EsCoin.sol";

/**
 * Deploys the ElyScreener launcher and launches one tiny smoke coin to prove it works end to end.
 *
 * env: PRIVATE_KEY (deployer and keeper), OWNER (owns the launcher), TREASURY (gets the platform share),
 *      KEEPER, WHYPE, NPM (Uniswap v3 position manager), POOL_FEE, TICK_SPACING, START_MC, LEVEL1_MC,
 *      LEVEL2_MC (wei of HYPE for the whole supply), SMOKE_BUY (wei, 0 = skip)
 * Writes deployments/<chain id>.json.
 */
contract DeployEs is Script {
    function run() external {
        string memory raw = vm.envString("PRIVATE_KEY");
        bytes memory rb = bytes(raw);
        bool hasPrefix = rb.length > 1 && rb[0] == "0" && (rb[1] == "x" || rb[1] == "X");
        uint256 key = vm.parseUint(hasPrefix ? raw : string.concat("0x", raw));
        address me = vm.addr(key);
        address owner = vm.envAddress("OWNER");
        address treasury = vm.envAddress("TREASURY");
        address keeper = vm.envAddress("KEEPER");
        address whype = vm.envAddress("WHYPE");
        address npm = vm.envAddress("NPM");
        uint24 poolFee = uint24(vm.envUint("POOL_FEE"));
        int24 spacing = int24(int256(vm.envUint("TICK_SPACING")));
        uint256 startMc = vm.envUint("START_MC");
        uint256 l1 = vm.envUint("LEVEL1_MC");
        uint256 l2 = vm.envUint("LEVEL2_MC");
        uint256 smokeBuy = vm.envOr("SMOKE_BUY", uint256(0));

        require(owner != address(0) && treasury != address(0) && keeper != address(0), "addresses");
        require(l1 > startMc && l2 > l1, "levels must sit above the start market cap, level 2 above level 1");
        require(spacing > 0 && poolFee > 0, "pool settings");
        console2.log("deployer", me, "balance", me.balance);
        console2.log("owner", owner);
        console2.log("treasury", treasury);
        console2.log("startMc", startMc);
        console2.log("level1Mc", l1);
        console2.log("level2Mc", l2);

        vm.startBroadcast(key);
        EsLauncher l = new EsLauncher(owner, IV3PositionManager(npm), IWrappedNative(whype), poolFee, spacing, treasury, startMc, l1, l2, keeper);
        if (smokeBuy > 0) l.launch{value: smokeBuy}("Smoke Check", "SMOKE", "", me, 0);
        vm.stopBroadcast();

        require(l.owner() == owner && l.keeper() == keeper && l.treasury() == treasury, "settings");
        require(l.startMc() == startMc && l.level1Mc() == l1 && l.level2Mc() == l2, "levels");
        require(l.fee() == poolFee && l.tickSpacing() == spacing, "pool");
        if (smokeBuy > 0) {
            require(l.coinCount() == 1, "smoke coin missing");
            address c = l.allCoins(0);
            require(EsCoin(c).balanceOf(me) > 0, "smoke buy failed");
            (, address pool, address creator,,) = l.coins(c);
            require(pool != address(0) && creator == me, "smoke pool");
            console2.log("smoke coin", c);
        }
        console2.log("launcher", address(l));

        string memory o = "d";
        vm.serializeAddress(o, "launcher", address(l));
        vm.serializeUint(o, "block", block.number);
        vm.serializeAddress(o, "owner", owner);
        vm.serializeAddress(o, "treasury", treasury);
        vm.serializeAddress(o, "keeper", keeper);
        vm.serializeAddress(o, "whype", whype);
        vm.serializeAddress(o, "positionManager", npm);
        vm.serializeUint(o, "startMc", startMc);
        vm.serializeUint(o, "level1Mc", l1);
        string memory json = vm.serializeUint(o, "level2Mc", l2);
        vm.writeJson(json, string.concat("deployments/", vm.toString(block.chainid), ".json"));
    }
}
