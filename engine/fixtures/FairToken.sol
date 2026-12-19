// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
contract FairToken is ERC20 { constructor() ERC20("Fair","FAIR") { _mint(msg.sender, 1_000_000e18); } }
