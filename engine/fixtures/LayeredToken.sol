// SPDX-License-Identifier: MIT
// Shaped like USDC on Base: the ERC-20 interface reached through two inheritance paths,
// minting gated by an allow-list modifier with per-minter allowances, and minter management.
pragma solidity ^0.8.20;
interface IToken { function totalSupply() external view returns (uint256); function balanceOf(address a) external view returns (uint256); function transfer(address to, uint256 v) external returns (bool); }
abstract contract AbstractToken is IToken { function _transfer(address from, address to, uint256 v) internal virtual; }
abstract contract AuthExtension is AbstractToken { function transferWithAuthorization(address from, address to, uint256 v) external { _transfer(from, to, v); } }
contract BaseToken is AbstractToken {
  address public owner = msg.sender; address public masterMinter = msg.sender; uint256 public override totalSupply;
  mapping(address => uint256) internal balances; mapping(address => bool) internal minters; mapping(address => uint256) internal minterAllowed;
  modifier onlyMinters() { require(minters[msg.sender], "not a minter"); _; }
  modifier onlyMasterMinter() { require(msg.sender == masterMinter, "not master"); _; }
  function balanceOf(address a) external view override returns (uint256) { return balances[a]; }
  function transfer(address to, uint256 v) external override returns (bool) { _transfer(msg.sender, to, v); return true; }
  function _transfer(address from, address to, uint256 v) internal override { balances[from] -= v; balances[to] += v; }
  function mint(address to, uint256 v) external onlyMinters returns (bool) { require(v <= minterAllowed[msg.sender], "over allowance"); minterAllowed[msg.sender] -= v; totalSupply += v; balances[to] += v; return true; }
  function configureMinter(address m, uint256 a) external onlyMasterMinter { minters[m] = true; minterAllowed[m] = a; }
  function removeMinter(address m) external onlyMasterMinter { minters[m] = false; }
}
contract LayeredToken is BaseToken, AuthExtension {}
