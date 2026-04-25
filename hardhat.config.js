require("@nomicfoundation/hardhat-toolbox");
require("@openzeppelin/hardhat-upgrades");
require("dotenv").config();

module.exports = {
  solidity: {
    version: "0.8.24", // Make sure this matches your contract pragma
    settings: {
      evmVersion: "cancun", // This is the magic line
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },
  networks: {
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
    }
  },
   etherscan: {
    
      apiKey: process.env.ETHERSCAN_API_KEY ,
    },

  
  sourcify:{
    enable:true,
  }
};