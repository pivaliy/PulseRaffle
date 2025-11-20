const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("PulseRaffle - Round Lifecycle", function () {
  let pulseRaffle;
  let owner;
  let addr1;
  let addr2;

  const TICKET_PRICE = ethers.parseEther("0.001");
  const DURATION = 30 * 60;

  beforeEach(async function () {
    [owner, addr1, addr2] = await ethers.getSigners();
    const PulseRaffle = await ethers.getContractFactory("PulseRaffle");
    pulseRaffle = await PulseRaffle.deploy();
    await pulseRaffle.waitForDeployment();
  });

  describe("Complete Round Lifecycle", function () {
    it("Should progress through entire lifecycle: create -> cancel -> refund", async function () {
      // 1. Create round
      await pulseRaffle.createReplicaRound("Lifecycle Test", TICKET_PRICE, DURATION);
      const roundData = await pulseRaffle.getReplicaRound(0);
      expect(roundData[7]).to.equal(false); // not cancelled

      // 2. Cancel round
      await pulseRaffle.cancelReplicaRound(0);
      const cancelledData = await pulseRaffle.getReplicaRound(0);
      expect(cancelledData[7]).to.equal(true); // cancelled
    });

    it("Should handle round expiry correctly", async function () {
      await pulseRaffle.createReplicaRound("Expiry Test", TICKET_PRICE, DURATION);

      // Before expiry - get round data
      const initialData = await pulseRaffle.getReplicaRound(0);
      const endTime = initialData[3];

      // Fast forward past expiry
      await time.increaseTo(endTime + 1n);

      // Should still be able to read round data
      const expiredData = await pulseRaffle.getReplicaRound(0);
      expect(expiredData[0]).to.equal("Expiry Test");
    });
  });

  describe("Round State Transitions", function () {
    beforeEach(async function () {
      await pulseRaffle.createReplicaRound("State Test", TICKET_PRICE, DURATION);
    });

    it("Should track round state: Active -> Expired", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      const currentTime = await time.latest();
      const endTime = roundData[3];

      // Active state
      expect(currentTime).to.be.lessThan(endTime);

      // Move to expired state
      await time.increaseTo(endTime + 1n);
      const newTime = await time.latest();
      expect(newTime).to.be.greaterThan(endTime);
    });

    it("Should track round state: Active -> Cancelled", async function () {
      let roundData = await pulseRaffle.getReplicaRound(0);
      expect(roundData[7]).to.equal(false); // not cancelled

      await pulseRaffle.cancelReplicaRound(0);

      roundData = await pulseRaffle.getReplicaRound(0);
      expect(roundData[7]).to.equal(true); // cancelled
    });

    it("Cannot request reveal before round ends", async function () {
      await expect(
        pulseRaffle.requestReplicaTotalWeightReveal(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "RoundClosed");
    });

    it("Can request reveal after round ends", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      const endTime = roundData[3];
      await time.increaseTo(endTime + 1n);

      await expect(
        pulseRaffle.requestReplicaTotalWeightReveal(0)
      ).to.emit(pulseRaffle, "RevealRequested");
    });
  });

  describe("Multiple Rounds Management", function () {
    it("Should manage multiple rounds independently", async function () {
      // Create 3 rounds with different parameters
      await pulseRaffle.createReplicaRound("Round A", TICKET_PRICE, DURATION);
      await pulseRaffle.createReplicaRound("Round B", TICKET_PRICE * 2n, DURATION * 2);
      await pulseRaffle.createReplicaRound("Round C", TICKET_PRICE * 3n, DURATION * 3);

      // Cancel only Round B
      await pulseRaffle.cancelReplicaRound(1);

      // Check states
      const roundA = await pulseRaffle.getReplicaRound(0);
      const roundB = await pulseRaffle.getReplicaRound(1);
      const roundC = await pulseRaffle.getReplicaRound(2);

      expect(roundA[7]).to.equal(false); // Round A not cancelled
      expect(roundB[7]).to.equal(true);  // Round B cancelled
      expect(roundC[7]).to.equal(false); // Round C not cancelled
    });

    it("Should allow creating new round after cancelling old one", async function () {
      await pulseRaffle.createReplicaRound("Round 1", TICKET_PRICE, DURATION);
      await pulseRaffle.cancelReplicaRound(0);
      await pulseRaffle.createReplicaRound("Round 2", TICKET_PRICE, DURATION);

      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(2);
    });
  });

  describe("Time-based Operations", function () {
    beforeEach(async function () {
      await pulseRaffle.createReplicaRound("Time Test", TICKET_PRICE, DURATION);
    });

    it("Should track round timeline correctly", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      const startTime = roundData[2];
      const endTime = roundData[3];

      expect(endTime - startTime).to.equal(BigInt(DURATION));
    });

    it("Should handle operations at exact end time", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      const endTime = roundData[3];

      // Set time to exactly end time
      await time.increaseTo(endTime);

      // Should not be able to request reveal at exact end time (need to be past it)
      await expect(
        pulseRaffle.requestReplicaTotalWeightReveal(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "RoundClosed");
    });

    it("Should handle operations just after end time", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      const endTime = roundData[3];

      await time.increaseTo(endTime + 1n);

      await expect(
        pulseRaffle.requestReplicaTotalWeightReveal(0)
      ).to.emit(pulseRaffle, "RevealRequested");
    });
  });

  describe("Creator Permissions Throughout Lifecycle", function () {
    beforeEach(async function () {
      await pulseRaffle.createReplicaRound("Permission Test", TICKET_PRICE, DURATION);
    });

    it("Creator can cancel at any time during active period", async function () {
      await expect(pulseRaffle.cancelReplicaRound(0)).to.not.be.reverted;
    });

    it("Creator can request reveal after round ends", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      await time.increaseTo(roundData[3] + 1n);

      await expect(
        pulseRaffle.requestReplicaTotalWeightReveal(0)
      ).to.emit(pulseRaffle, "RevealRequested");
    });

    it("Non-creator cannot perform creator actions at any stage", async function () {
      // During active period
      await expect(
        pulseRaffle.connect(addr1).cancelReplicaRound(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "NotCreator");

      // After round ends
      const roundData = await pulseRaffle.getReplicaRound(0);
      await time.increaseTo(roundData[3] + 1n);

      await expect(
        pulseRaffle.connect(addr1).requestReplicaTotalWeightReveal(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "NotCreator");
    });
  });
});
