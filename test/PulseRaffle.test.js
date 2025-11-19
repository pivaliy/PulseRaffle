const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("PulseRaffle", function () {
  let pulseRaffle;
  let owner;
  let addr1;
  let addr2;
  let addrs;

  const TICKET_PRICE = ethers.parseEther("0.001");
  const DURATION = 30 * 60; // 30 minutes

  beforeEach(async function () {
    [owner, addr1, addr2, ...addrs] = await ethers.getSigners();
    const PulseRaffle = await ethers.getContractFactory("PulseRaffle");
    pulseRaffle = await PulseRaffle.deploy();
    await pulseRaffle.waitForDeployment();
  });

  describe("Round Creation", function () {
    it("Should create a new round with valid parameters", async function () {
      const tx = await pulseRaffle.createReplicaRound(
        "Test Round",
        TICKET_PRICE,
        DURATION
      );

      await expect(tx)
        .to.emit(pulseRaffle, "RoundCreated")
        .withArgs(0, owner.address, TICKET_PRICE, await time.latest() + DURATION);

      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(1);
    });

    it("Should revert when ticket price is zero", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Test Round", 0, DURATION)
      ).to.be.revertedWithCustomError(pulseRaffle, "InvalidPrice");
    });

    it("Should revert when duration is too short", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Test Round", TICKET_PRICE, 5 * 60)
      ).to.be.revertedWithCustomError(pulseRaffle, "InvalidDuration");
    });

    it("Should revert when duration is too long", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Test Round", TICKET_PRICE, 15 * 24 * 60 * 60)
      ).to.be.revertedWithCustomError(pulseRaffle, "InvalidDuration");
    });

    it("Should increment round ID for each new round", async function () {
      await pulseRaffle.createReplicaRound("Round 1", TICKET_PRICE, DURATION);
      await pulseRaffle.createReplicaRound("Round 2", TICKET_PRICE, DURATION);
      await pulseRaffle.createReplicaRound("Round 3", TICKET_PRICE, DURATION);

      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(3);
    });
  });

  describe("Round Cancellation", function () {
    beforeEach(async function () {
      await pulseRaffle.createReplicaRound("Test Round", TICKET_PRICE, DURATION);
    });

    it("Should allow creator to cancel a round", async function () {
      await expect(pulseRaffle.cancelReplicaRound(0))
        .to.emit(pulseRaffle, "RoundCancelled")
        .withArgs(0);
    });

    it("Should revert when non-creator tries to cancel", async function () {
      await expect(
        pulseRaffle.connect(addr1).cancelReplicaRound(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "NotCreator");
    });

    it("Should revert when cancelling non-existent round", async function () {
      await expect(
        pulseRaffle.cancelReplicaRound(999)
      ).to.be.revertedWithCustomError(pulseRaffle, "NotCreator");
    });

    it("Should revert when cancelling already cancelled round", async function () {
      await pulseRaffle.cancelReplicaRound(0);
      await expect(
        pulseRaffle.cancelReplicaRound(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "AlreadyCancelled");
    });
  });

  describe("Round Queries", function () {
    beforeEach(async function () {
      await pulseRaffle.createReplicaRound("Test Round", TICKET_PRICE, DURATION);
    });

    it("Should return correct round data", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      expect(roundData[0]).to.equal("Test Round"); // name
      expect(roundData[1]).to.equal(TICKET_PRICE); // ticketPrice
      expect(roundData[4]).to.equal(0); // prizePool
      expect(roundData[5]).to.equal(0); // ticketCount
      expect(roundData[6]).to.equal(false); // closed
      expect(roundData[7]).to.equal(false); // cancelled
    });

    it("Should return zero tickets for address with no tickets", async function () {
      const tickets = await pulseRaffle.ticketsOf(addr1.address, 0);
      expect(tickets).to.equal(0);
    });

    it("Should return correct nextRoundId", async function () {
      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(1);
    });
  });

  describe("Access Control", function () {
    beforeEach(async function () {
      await pulseRaffle.createReplicaRound("Test Round", TICKET_PRICE, DURATION);
    });

    it("Only creator can request weight reveal", async function () {
      await time.increase(DURATION + 1);
      await expect(
        pulseRaffle.connect(addr1).requestReplicaTotalWeightReveal(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "NotCreator");
    });

    it("Only creator can cancel round", async function () {
      await expect(
        pulseRaffle.connect(addr1).cancelReplicaRound(0)
      ).to.be.revertedWithCustomError(pulseRaffle, "NotCreator");
    });
  });

  describe("Edge Cases", function () {
    it("Should handle multiple rounds simultaneously", async function () {
      await pulseRaffle.createReplicaRound("Round 1", TICKET_PRICE, DURATION);
      await pulseRaffle.createReplicaRound("Round 2", TICKET_PRICE * 2n, DURATION * 2);

      const round1 = await pulseRaffle.getReplicaRound(0);
      const round2 = await pulseRaffle.getReplicaRound(1);

      expect(round1[0]).to.equal("Round 1");
      expect(round2[0]).to.equal("Round 2");
      expect(round1[1]).to.equal(TICKET_PRICE);
      expect(round2[1]).to.equal(TICKET_PRICE * 2n);
    });

    it("Should handle maximum duration", async function () {
      const maxDuration = 14 * 24 * 60 * 60; // 14 days
      await expect(
        pulseRaffle.createReplicaRound("Max Duration Round", TICKET_PRICE, maxDuration)
      ).to.not.be.reverted;
    });

    it("Should handle minimum duration", async function () {
      const minDuration = 10 * 60; // 10 minutes
      await expect(
        pulseRaffle.createReplicaRound("Min Duration Round", TICKET_PRICE, minDuration)
      ).to.not.be.reverted;
    });
  });
});
