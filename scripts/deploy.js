const { ethers, upgrades } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  const Factory = await ethers.getContractFactory("DynamicNft");

  const lockedURI = "ipfs://bafkreibmha2ppflz5ngfhuq7zvgxa2zsrpiyucmgjrcl3ippnd342nhtwe"; 
  const unlockedURI = "ipfs://bafkreifmiwq5ksuiafkmfqtpza2pw4wpmhzk65t2sg34xy7ram365ovgca";
  const mintPrice = ethers.parseEther("0.002"); 

  console.log("Deploying Proxy...");
  const proxy = await upgrades.deployProxy(
    Factory,
    [lockedURI, unlockedURI, mintPrice, deployer.address],
    { kind: "uups" }
  );

  await proxy.waitForDeployment();
  console.log("DynamicNft Proxy deployed to:", await proxy.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});