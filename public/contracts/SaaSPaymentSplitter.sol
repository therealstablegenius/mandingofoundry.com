// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
contract SaaSPaymentSplitter is ReentrancyGuard,EIP712 {
 using SafeERC20 for IERC20;
 address public immutable treasuryWallet;
 address public immutable gasRelayerWallet;
 address public immutable usdc;
 address public immutable signer;
 uint256 public immutable platformFeeBps;
 bytes32 constant TYPEHASH=keccak256("Quote(bytes32 invoiceHash,address payer,address token,uint256 amount,uint256 expiry)");
 mapping(bytes32=>bool) public processedInvoices;
 event PaymentVerified(bytes32 indexed invoiceHash,address indexed payer,address token,uint256 totalAmount,uint256 platformShare,uint256 gasShare);
 constructor(address t,address g,address u,address s,uint256 b) EIP712("AXIOM","1"){
 require(t!=address(0)&&g!=address(0)&&t!=g&&u.code.length>0&&s!=address(0)&&b<=10000);
 treasuryWallet=t;gasRelayerWallet=g;usdc=u;signer=s;platformFeeBps=b;
 }
 function pay(bytes32 id,address token,uint256 amount,uint256 expiry,bytes calldata sig) external payable nonReentrant {
 require(!processedInvoices[id]&&id!=0&&block.timestamp<=expiry&&amount>0);
 require(ECDSA.recover(_hashTypedDataV4(keccak256(abi.encode(TYPEHASH,id,msg.sender,token,amount,expiry))),sig)==signer);
 processedInvoices[id]=true;
 uint256 a=amount*platformFeeBps/10000;uint256 b=amount-a;
 if(token==address(0)){
 require(msg.value==amount);
 if(a>0){(bool x,)=treasuryWallet.call{value:a}("");require(x);}
 if(b>0){(bool y,)=gasRelayerWallet.call{value:b}("");require(y);}
 }else{
 require(token==usdc&&msg.value==0);
 IERC20 coin=IERC20(token);
 uint256 t=coin.balanceOf(treasuryWallet);uint256 g=coin.balanceOf(gasRelayerWallet);
 if(a>0)coin.safeTransferFrom(msg.sender,treasuryWallet,a);
 if(b>0)coin.safeTransferFrom(msg.sender,gasRelayerWallet,b);
 require(coin.balanceOf(treasuryWallet)==t+a&&coin.balanceOf(gasRelayerWallet)==g+b);
 }
 emit PaymentVerified(id,msg.sender,token,amount,a,b);
 }
}
