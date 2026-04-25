require("dotenv").config();
const express = require("express");
const { ethers } = require("ethers");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());


const visitCounts = {}; 
const VISIT_THRESHOLD = 5;

// Provider & Wallet (The "Owner" who pays the gas for unlocking)
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

// Minimal ABI to interact with your DynamicNft
const abi = [
  "function unlockUser(address user) external",
  "function balanceOf(address account, uint256 id) view returns (uint256)",
  "function stage(address) view returns (uint256)",
  "function uriFor(address holder) view returns (string)"
];

const contract = new ethers.Contract(process.env.CONTRACT_ADDRESS, abi, wallet);

// POST: Record a visit
app.post("/api/visit", async (req, res) => {
  const { address } = req.body;

  if (!ethers.isAddress(address)) return res.status(400).json({ error: "Invalid address" });

  try {
    // 1. Verify Ownership
    const balance = await contract.balanceOf(address, 0);
    if (balance === 0n) return res.status(403).json({ error: "You must own the NFT to record visits" });

    // 2. Increment Visit
    visitCounts[address] = (visitCounts[address] || 0) + 1;
    const currentVisits = visitCounts[address];

    // 3. Check for Unlock
    let unlockedTx = null;
    if (currentVisits >= VISIT_THRESHOLD) {
      const userStage = await contract.stage(address);
      
      if (userStage === 0n) {
        console.log(`Unlocking NFT for ${address}...`);
        const tx = await contract.unlockUser(address);
        await tx.wait();
        unlockedTx = tx.hash;
      }
    }

    res.json({ 
      success: true, 
      visits: currentVisits, 
      unlocked: currentVisits >= VISIT_THRESHOLD,
      tx: unlockedTx 
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Blockchain interaction failed" });
  }
});

// GET: Check status
app.get("/api/status/:address", async (req, res) => {
  const { address } = req.params;
  try {
    const [userStage, metadataUri] = await Promise.all([
      contract.stage(address),
      contract.uriFor(address)
    ]);

    res.json({
      visits: visitCounts[address] || 0,
      isUnlocked: userStage > 0n,
      metadataUri
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch status" });
  }
});

app.listen(process.env.PORT, () => console.log(`Backend live on port ${process.env.PORT}`));