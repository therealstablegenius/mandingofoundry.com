// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
contract ShadyToken is ERC20, Ownable, Pausable {
  mapping(address=>bool) public isBlacklisted;
  uint256 public sellFee = 5;
  bool public tradingOpen;
  constructor() ERC20("Shady","SHDY") Ownable(msg.sender) {}
  function mint(address to, uint256 amt) external onlyOwner { _mint(to, amt); }
  function blacklist(address a, bool v) external onlyOwner { isBlacklisted[a] = v; }
  function setSellFee(uint256 f) external onlyOwner { sellFee = f; }
  function enableTrading() external onlyOwner { tradingOpen = true; }
  function pause() external onlyOwner { _pause(); }
  function unpause() external onlyOwner { _unpause(); }
  function withdrawETH() external onlyOwner { (bool ok,) = owner().call{value: address(this).balance}(""); require(ok, "send failed"); }
  function _update(address from, address to, uint256 v) internal override whenNotPaused {
    require(!isBlacklisted[from] && !isBlacklisted[to], "Blacklisted");
    require(tradingOpen || from == owner(), "Trading not open");
    super._update(from, to, v);
  }
}
