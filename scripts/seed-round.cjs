const hre = require("hardhat");

async function main() {
  const PULSE_RAFFLE_ADDRESS = "0xC4920273F5332CFDe8561F3619Ce14910865E195";

  console.log("🎰 Creating test raffle round...");
  console.log(`Contract: ${PULSE_RAFFLE_ADDRESS}`);
  console.log("");

  // Get contract instance
  const pulseRaffle = await hre.ethers.getContractAt("PulseRaffle", PULSE_RAFFLE_ADDRESS);

  // Round parameters
  const roundName = "Test Round #1";
  const ticketPrice = hre.ethers.parseEther("0.001"); // 0.001 ETH per ticket
  const duration = 30 * 60; // 30 minutes in seconds

  console.log("📋 Round Configuration:");
  console.log(`  Name: ${roundName}`);
  console.log(`  Ticket Price: ${hre.ethers.formatEther(ticketPrice)} ETH`);
  console.log(`  Duration: ${duration / 60} minutes`);
  console.log("");

  // Create the round
  console.log("🚀 Creating round...");
  const tx = await pulseRaffle.createReplicaRound(roundName, ticketPrice, duration);
  console.log(`  Transaction hash: ${tx.hash}`);

  // Wait for confirmation
  const receipt = await tx.wait();
  console.log(`  ✅ Confirmed in block ${receipt.blockNumber}`);

  // Get the round ID from the event
  const event = receipt.logs.find(log => {
    try {
      const parsed = pulseRaffle.interface.parseLog(log);
      return parsed.name === "RoundCreated";
    } catch {
      return false;
    }
  });

  if (event) {
    const parsed = pulseRaffle.interface.parseLog(event);
    const roundId = parsed.args.roundId;
    console.log("");
    console.log("🎉 Round created successfully!");
    console.log(`  Round ID: ${roundId}`);
    console.log("");

    // Get round details
    const roundData = await pulseRaffle.getReplicaRound(roundId);
    const endTime = new Date(Number(roundData[3]) * 1000);

    console.log("📊 Round Details:");
    console.log(`  Name: ${roundData[0]}`);
    console.log(`  Ticket Price: ${hre.ethers.formatEther(roundData[1])} ETH`);
    console.log(`  Start Time: ${new Date(Number(roundData[2]) * 1000).toLocaleString()}`);
    console.log(`  End Time: ${endTime.toLocaleString()}`);
    console.log(`  Prize Pool: ${hre.ethers.formatEther(roundData[4])} ETH`);
    console.log(`  Tickets Sold: ${roundData[5]}`);
    console.log("");
    console.log("✨ Users can now purchase tickets on the frontend!");
    console.log(`   View on Etherscan: https://sepolia.etherscan.io/address/${PULSE_RAFFLE_ADDRESS}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Failed to create round:");
    console.error(error);
    process.exit(1);
  });
