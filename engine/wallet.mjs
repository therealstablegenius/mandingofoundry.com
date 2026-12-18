import {BrowserProvider,Contract,getAddress,ZeroAddress} from 'ethers'
window.payQuote=async({domain,q,signature},status)=>{
 const p=new BrowserProvider(window.ethereum)
 const s=await p.getSigner()
 if((await p.getNetwork()).chainId!==BigInt(domain.chainId)||s.address!==getAddress(q.payer))throw Error('Select the quoted network and payer in your wallet.')
 if(q.token!==ZeroAddress){
 const token=new Contract(q.token,['function allowance(address,address) view returns(uint256)','function approve(address,uint256) returns(bool)'],s)
 if(await token.allowance(s.address,domain.verifyingContract)<BigInt(q.amount)){
 status('Confirm exact USDC allowance in wallet');await(await token.approve(domain.verifyingContract,q.amount)).wait()
 }}
 status('Review payment in wallet')
 const split=new Contract(domain.verifyingContract,['function pay(bytes32,address,uint256,uint256,bytes) payable'],s)
 const tx=await split.pay(q.invoiceHash,q.token,q.amount,q.expiry,signature,{value:q.token===ZeroAddress?q.amount:0})
 status('Waiting for confirmations · '+tx.hash)
 await tx.wait(2);return tx.hash
}
