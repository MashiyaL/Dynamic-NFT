// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/token/ERC1155/ERC1155Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

contract DynamicNft is Initializable, ERC1155Upgradeable, OwnableUpgradeable, UUPSUpgradeable {

    uint256 public mintPrice;
    string  public lockedURI;
    string  public unlockedURI;

    mapping(address => uint256) public stage; 

    event Minted(address indexed to);
    event Unlocked(address indexed user);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() { _disableInitializers(); }

    function initialize(
        string memory _lockedURI,
        string memory _unlockedURI,
        uint256 _mintPrice,
        address _owner
    ) public initializer {
        __ERC1155_init(_lockedURI);
        __Ownable_init(_owner);
        lockedURI   = _lockedURI;
        unlockedURI = _unlockedURI;
        mintPrice   = _mintPrice;
    }



    function safeTransferFrom(address, address, uint256, uint256, bytes memory)
        public pure override { revert("Soulbound: non-transferable"); }

    function safeBatchTransferFrom(address, address, uint256[] memory, uint256[] memory, bytes memory)
        public pure override { revert("Soulbound: non-transferable"); }

    // ── Mint ──────────────────────────────────────────────

    function mint() external payable {
        require(msg.value >= mintPrice,        "Insufficient payment");
        require(balanceOf(msg.sender, 0) == 0, "Already minted");

        _mint(msg.sender, 0, 1, "");
        emit Minted(msg.sender);

        if (msg.value > mintPrice)
            payable(msg.sender).transfer(msg.value - mintPrice);
    }

    function unlockUser(address user) external onlyOwner {
        require(balanceOf(user, 0) > 0, "User must own NFT");
        require(stage[user] == 0,       "Already unlocked");
        stage[user] = 1;
        emit Unlocked(user);
    }



    function uri(uint256) public view override returns (string memory) {
        return lockedURI; // fallback for marketplace calls
    }

    function uriFor(address holder) public view returns (string memory) {
        return stage[holder] >= 1 ? unlockedURI : lockedURI;
    }

  

    function setLockedURI(string memory _uri)   external onlyOwner { lockedURI = _uri; }
    function setUnlockedURI(string memory _uri) external onlyOwner { unlockedURI = _uri; }
    function setMintPrice(uint256 _price)        external onlyOwner { mintPrice = _price; }

    function withdraw() external onlyOwner {
        (bool ok,) = payable(owner()).call{value: address(this).balance}("");
        require(ok, "Withdraw failed");
    }

    function _authorizeUpgrade(address) internal override onlyOwner {}
}