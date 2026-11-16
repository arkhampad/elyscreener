// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {ElyRouter} from "../src/ElyRouter.sol";

/// Deploys the low-fee router for automated traders. env: PRIVATE_KEY, OWNER, TREASURY, FEE_BPS
contract DeployBot is Script {
    function run() external {
        string memory raw = vm.envString("PRIVATE_KEY");
        bytes memory rb = bytes(raw);
        bool hasPrefix = rb.length > 1 && rb[0] == "0" && (rb[1] == "x" || rb[1] == "X");
        uint256 key = vm.parseUint(hasPrefix ? raw : string.concat("0x", raw));
        address owner = vm.envAddress("OWNER");
        address treasury = vm.envAddress("TREASURY");
        uint16 feeBps = uint16(vm.envUint("FEE_BPS"));
        vm.startBroadcast(key);
        ElyRouter r = new ElyRouter(owner, treasury, feeBps, address(0));
        vm.stopBroadcast();
        require(r.owner() == owner && r.treasury() == treasury && r.feeBps() == feeBps, "settings");
        console2.log("router", address(r));
        vm.createDir("deployments", true);
        vm.writeFile("deployments/bot-99901.json", string.concat('{"router":"', vm.toString(address(r)), '"}'));
    }
}
