// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";

contract MockWrapped {
    string public name = "Wrapped HYPE";
    string public symbol = "WHYPE";
    uint8 public decimals = 18;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function deposit() public payable {
        balanceOf[msg.sender] += msg.value;
    }

    function withdraw(uint256 w) external {
        balanceOf[msg.sender] -= w;
        payable(msg.sender).transfer(w);
    }

    function totalSupply() external view returns (uint256) {
        return address(this).balance;
    }

    function approve(address s, uint256 w) external returns (bool) {
        allowance[msg.sender][s] = w;
        return true;
    }

    function transfer(address d, uint256 w) external returns (bool) {
        return transferFrom(msg.sender, d, w);
    }

    function transferFrom(address s, address d, uint256 w) public returns (bool) {
        require(balanceOf[s] >= w, "bal");
        if (s != msg.sender && allowance[s][msg.sender] != type(uint256).max) {
            require(allowance[s][msg.sender] >= w, "allow");
            allowance[s][msg.sender] -= w;
        }
        balanceOf[s] -= w;
        balanceOf[d] += w;
        return true;
    }

    receive() external payable {
        deposit();
    }
}

interface ISwapRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata) external payable returns (uint256);
}

interface INpmView {
    function positions(uint256)
        external
        view
        returns (uint96, address, address, address, uint24, int24, int24, uint128, uint256, uint256, uint128, uint128);
}

interface IV3PoolView {
    function slot0() external view returns (uint160, int24, uint16, uint16, uint16, uint8, bool);
    function liquidity() external view returns (uint128);
}

