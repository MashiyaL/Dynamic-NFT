const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");

describe("DynamicNft", function () {
  let contract;
  let owner;
  let user1;
  let user2;

  const LOCKED_URI   = "ipfs://locked-cid/locked.json";
  const UNLOCKED_URI = "ipfs://unlocked-cid/unlocked.json";
  const MINT_PRICE   = ethers.parseEther("0.002");

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const Contract = await ethers.getContractFactory("DynamicNft");
    contract = await upgrades.deployProxy(Contract, [
      LOCKED_URI,
      UNLOCKED_URI,
      MINT_PRICE,
      owner.address
    ], { kind: "uups" });

    await contract.waitForDeployment();
  });

  // ── Deploy ─────────────────────────────────────────────

  describe("Deployment", function () {
    it("should set the correct lockedURI", async function () {
      expect(await contract.lockedURI()).to.equal(LOCKED_URI);
    });

    it("should set the correct unlockedURI", async function () {
      expect(await contract.unlockedURI()).to.equal(UNLOCKED_URI);
    });

    it("should set the correct mint price", async function () {
      expect(await contract.mintPrice()).to.equal(MINT_PRICE);
    });

    it("should set the correct owner", async function () {
      expect(await contract.owner()).to.equal(owner.address);
    });
  });

  // ── Mint ───────────────────────────────────────────────

  describe("Mint", function () {
    it("should mint successfully with correct payment", async function () {
      await contract.connect(user1).mint({ value: MINT_PRICE });
      expect(await contract.balanceOf(user1.address, 0)).to.equal(1);
    });

    it("should emit Minted event", async function () {
      await expect(contract.connect(user1).mint({ value: MINT_PRICE }))
        .to.emit(contract, "Minted")
        .withArgs(user1.address);
    });

    it("should refund excess payment", async function () {
      const excess      = ethers.parseEther("0.005");
      const balBefore   = await ethers.provider.getBalance(user1.address);
      const tx          = await contract.connect(user1).mint({ value: excess });
      const receipt     = await tx.wait();
      const gasCost     = receipt.gasUsed * receipt.gasPrice;
      const balAfter    = await ethers.provider.getBalance(user1.address);

      // user paid mintPrice + gas, excess was refunded
      expect(balBefore - balAfter).to.be.closeTo(MINT_PRICE + gasCost, ethers.parseEther("0.0001"));
    });

    it("should revert if payment is too low", async function () {
      await expect(
        contract.connect(user1).mint({ value: ethers.parseEther("0.001") })
      ).to.be.revertedWith("Insufficient payment");
    });

    it("should revert if user already minted", async function () {
      await contract.connect(user1).mint({ value: MINT_PRICE });
      await expect(
        contract.connect(user1).mint({ value: MINT_PRICE })
      ).to.be.revertedWith("Already minted");
    });
  });

  // ── Soulbound ──────────────────────────────────────────

  describe("Soulbound", function () {
    beforeEach(async function () {
      await contract.connect(user1).mint({ value: MINT_PRICE });
    });

    it("should revert on safeTransferFrom", async function () {
      await expect(
        contract.connect(user1).safeTransferFrom(user1.address, user2.address, 0, 1, "0x")
      ).to.be.revertedWith("Soulbound: non-transferable");
    });

    it("should revert on safeBatchTransferFrom", async function () {
      await expect(
        contract.connect(user1).safeBatchTransferFrom(user1.address, user2.address, [0], [1], "0x")
      ).to.be.revertedWith("Soulbound: non-transferable");
    });
  });

  // ── Unlock ─────────────────────────────────────────────

  describe("UnlockUser", function () {
    beforeEach(async function () {
      await contract.connect(user1).mint({ value: MINT_PRICE });
    });

    it("should unlock user and set stage to 1", async function () {
      await contract.connect(owner).unlockUser(user1.address);
      expect(await contract.stage(user1.address)).to.equal(1);
    });

    it("should emit Unlocked event", async function () {
      await expect(contract.connect(owner).unlockUser(user1.address))
        .to.emit(contract, "Unlocked")
        .withArgs(user1.address);
    });

    it("should revert if user does not own NFT", async function () {
      await expect(
        contract.connect(owner).unlockUser(user2.address)
      ).to.be.revertedWith("User must own NFT");
    });

    it("should revert if user already unlocked", async function () {
      await contract.connect(owner).unlockUser(user1.address);
      await expect(
        contract.connect(owner).unlockUser(user1.address)
      ).to.be.revertedWith("Already unlocked");
    });

    it("should revert if called by non-owner", async function () {
      await expect(
        contract.connect(user1).unlockUser(user1.address)
      ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    });
  });

  // ── Dynamic URI ────────────────────────────────────────

  describe("URI", function () {
    beforeEach(async function () {
      await contract.connect(user1).mint({ value: MINT_PRICE });
    });

    it("uri() should always return lockedURI", async function () {
      expect(await contract.uri(0)).to.equal(LOCKED_URI);
    });

    it("uriFor() should return lockedURI before unlock", async function () {
      expect(await contract.uriFor(user1.address)).to.equal(LOCKED_URI);
    });

    it("uriFor() should return unlockedURI after unlock", async function () {
      await contract.connect(owner).unlockUser(user1.address);
      expect(await contract.uriFor(user1.address)).to.equal(UNLOCKED_URI);
    });

    it("uriFor() should return lockedURI for user2 even if user1 is unlocked", async function () {
      await contract.connect(owner).unlockUser(user1.address);
      await contract.connect(user2).mint({ value: MINT_PRICE });
      expect(await contract.uriFor(user2.address)).to.equal(LOCKED_URI);
    });
  });

  // ── Admin ──────────────────────────────────────────────

  describe("Admin", function () {
    it("should update lockedURI", async function () {
      await contract.connect(owner).setLockedURI("ipfs://new-locked/");
      expect(await contract.lockedURI()).to.equal("ipfs://new-locked/");
    });

    it("should update unlockedURI", async function () {
      await contract.connect(owner).setUnlockedURI("ipfs://new-unlocked/");
      expect(await contract.unlockedURI()).to.equal("ipfs://new-unlocked/");
    });

    it("should update mint price", async function () {
      const newPrice = ethers.parseEther("0.005");
      await contract.connect(owner).setMintPrice(newPrice);
      expect(await contract.mintPrice()).to.equal(newPrice);
    });

    it("should revert setLockedURI if not owner", async function () {
      await expect(
        contract.connect(user1).setLockedURI("ipfs://hack/")
      ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    });

    it("should withdraw contract balance to owner", async function () {
      await contract.connect(user1).mint({ value: MINT_PRICE });
      const balBefore = await ethers.provider.getBalance(owner.address);
      const tx        = await contract.connect(owner).withdraw();
      const receipt   = await tx.wait();
      const gasCost   = receipt.gasUsed * receipt.gasPrice;
      const balAfter  = await ethers.provider.getBalance(owner.address);

      expect(balAfter - balBefore).to.be.closeTo(MINT_PRICE - gasCost, ethers.parseEther("0.0001"));
    });

    it("should revert withdraw if not owner", async function () {
      await expect(
        contract.connect(user1).withdraw()
      ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    });
  });

  // ── Upgrade ────────────────────────────────────────────

  describe("Upgrade", function () {
    it("should upgrade successfully as owner", async function () {
      const ContractV2 = await ethers.getContractFactory("DynamicNft");
      const upgraded   = await upgrades.upgradeProxy(await contract.getAddress(), ContractV2);
      expect(await upgraded.getAddress()).to.equal(await contract.getAddress());
    });

    it("should revert upgrade if not owner", async function () {
      const ContractV2 = await ethers.getContractFactory("DynamicNft", user1);
      await expect(
        upgrades.upgradeProxy(await contract.getAddress(), ContractV2)
      ).to.be.revertedWithCustomError(contract, "OwnableUnauthorizedAccount");
    });
  });
});