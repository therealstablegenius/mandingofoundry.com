// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@openzeppelin/contracts/proxy/Clones.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC1155/ERC1155Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/common/ERC2981Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "erc721a-upgradeable/contracts/ERC721AUpgradeable.sol";
struct Spec {string name; string symbol;address creator; uint96 royalty;uint256 supply;bytes32 root;}
abstract contract Creator is OwnableUpgradeable,ERC2981Upgradeable {
 address public minter;
 uint256 public cap;
 uint256 public issued;
 bytes32 public allowlistRoot;
 constructor(){_disableInitializers();}
 function initialize(Spec calldata s,address m) external virtual;
 function setup(Spec calldata s,address m) internal onlyInitializing {
 require(s.royalty<=1500&&s.supply>0&&s.supply<=10000&&m!=address(0));
 __Ownable_init(s.creator);__ERC2981_init();_setDefaultRoyalty(s.creator,s.royalty);
 cap=s.supply;minter=m;allowlistRoot=s.root;
 }
 function setMinter(address m) external onlyOwner{minter=m;}
 function reserve(uint256 start,uint256 n) internal{
 require(msg.sender==minter&&start==issued+1&&n>0&&n<=100&&issued+n<=cap);issued+=n;
 }
}
contract Art721 is Creator,ERC721AUpgradeable {
 mapping(uint256=>string) private urls;
 function initialize(Spec calldata s,address m) external override initializer initializerERC721A {setup(s,m);__ERC721A_init(s.name,s.symbol);}
 function _startTokenId() internal pure override returns(uint256){return 1;}
 function batchMint(uint256 start,string[] calldata uri) external{
 reserve(start,uri.length);
 for(uint256 i;i<uri.length;i++){require(bytes(uri[i]).length>0);urls[start+i]=uri[i];}
 _safeMint(owner(),uri.length);
 }
 function tokenURI(uint256 id) public view override returns(string memory){require(_exists(id));return urls[id];}
 function supportsInterface(bytes4 i) public view override(ERC721AUpgradeable,ERC2981Upgradeable) returns(bool){return ERC721AUpgradeable.supportsInterface(i)||ERC2981Upgradeable.supportsInterface(i);}
}
contract Art1155 is Creator,ERC1155Upgradeable {
 string public name;string public symbol;
 mapping(uint256=>string) private urls;
 function initialize(Spec calldata s,address m) external override initializer{setup(s,m);__ERC1155_init("");name=s.name;symbol=s.symbol;}
 function batchMint(uint256 start,string[] calldata links) external{
 reserve(start,links.length);
 uint256[] memory ids=new uint256[](links.length);uint256[] memory amounts=new uint256[](links.length);
 for(uint256 i;i<links.length;i++){require(bytes(links[i]).length>0);ids[i]=start+i;amounts[i]=1;urls[start+i]=links[i];emit URI(links[i],start+i);}
 _mintBatch(owner(),ids,amounts,"");
 }
 function uri(uint256 id) public view override returns(string memory){return urls[id];}
 function supportsInterface(bytes4 i) public view override(ERC1155Upgradeable,ERC2981Upgradeable) returns(bool){return super.supportsInterface(i);}
}
contract NFTStudioFactory {
 address public immutable a;address public immutable b;address public immutable minter;
 mapping(bytes32=>address) public collection;
 event CollectionDeployed(bytes32 indexed invoice,address indexed creator,address indexed cloneAddress);
 constructor(address m){require(m!=address(0));minter=m;a=address(new Art721());b=address(new Art1155());}
 function deployCollection(bytes32 invoice,bool multi,Spec calldata s) external returns(address clone){
 require(msg.sender==minter&&invoice!=0&&collection[invoice]==address(0));
 clone=Clones.clone(multi?b:a);collection[invoice]=clone;Creator(clone).initialize(s,minter);
 emit CollectionDeployed(invoice,s.creator,clone);
 }
}
