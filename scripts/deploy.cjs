const hre = require("hardhat");

async function main() {
  console.log("🚀 Deploying PulseRaffle to Sepolia...");

  // Get the contract factory
  const PulseRaffle = await hre.ethers.getContractFactory("PulseRaffle");

  // Deploy the contract
  console.log("📦 Deploying contract...");
  const pulseRaffle = await PulseRaffle.deploy();

  // Wait for deployment to complete
  await pulseRaffle.waitForDeployment();

  const contractAddress = await pulseRaffle.getAddress();

  console.log("✅ PulseRaffle deployed to:", contractAddress);
  console.log("");
  console.log("📝 Next steps:");
  console.log("1. Update PULSE_RAFFLE_ADDRESS in frontend/src/constants/contracts.ts");
  console.log(`   PULSE_RAFFLE_ADDRESS = "${contractAddress}"`);
  console.log("2. Verify contract on Etherscan (optional):");
  console.log(`   npx hardhat verify --network sepolia ${contractAddress}`);
  console.log("");
  console.log("🎉 Deployment complete!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Deployment failed:");
    console.error(error);
    process.exit(1);
  });
