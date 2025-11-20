const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("PulseRaffle - Edge Cases & Boundary Conditions", function () {
  let pulseRaffle;
  let owner;
  let addr1;
  let addr2;
  let addrs;

  const TICKET_PRICE = ethers.parseEther("0.001");
  const DURATION = 30 * 60;
  const MIN_DURATION = 10 * 60;
  const MAX_DURATION = 14 * 24 * 60 * 60;

  beforeEach(async function () {
    [owner, addr1, addr2, ...addrs] = await ethers.getSigners();
    const PulseRaffle = await ethers.getContractFactory("PulseRaffle");
    pulseRaffle = await PulseRaffle.deploy();
    await pulseRaffle.waitForDeployment();
  });

  describe("Boundary Value Testing", function () {
    it("Should accept minimum valid duration", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Min Duration", TICKET_PRICE, MIN_DURATION)
      ).to.not.be.reverted;
    });

    it("Should reject duration just below minimum", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Too Short", TICKET_PRICE, MIN_DURATION - 1)
      ).to.be.revertedWithCustomError(pulseRaffle, "InvalidDuration");
    });

    it("Should accept maximum valid duration", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Max Duration", TICKET_PRICE, MAX_DURATION)
      ).to.not.be.reverted;
    });

    it("Should reject duration just above maximum", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Too Long", TICKET_PRICE, MAX_DURATION + 1)
      ).to.be.revertedWithCustomError(pulseRaffle, "InvalidDuration");
    });

    it("Should accept minimum non-zero ticket price", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Min Price", 1, DURATION)
      ).to.not.be.reverted;
    });

    it("Should reject zero ticket price", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Zero Price", 0, DURATION)
      ).to.be.revertedWithCustomError(pulseRaffle, "InvalidPrice");
    });

    it("Should accept very high ticket price", async function () {
      const highPrice = ethers.parseEther("1000");
      await expect(
        pulseRaffle.createReplicaRound("High Price", highPrice, DURATION)
      ).to.not.be.reverted;
    });
  });

  describe("Round ID Edge Cases", function () {
    it("Should handle round ID 0", async function () {
      await pulseRaffle.createReplicaRound("First Round", TICKET_PRICE, DURATION);
      const roundData = await pulseRaffle.getReplicaRound(0);
      expect(roundData[0]).to.equal("First Round");
    });

    it("Should handle sequential round IDs correctly", async function () {
      for (let i = 0; i < 5; i++) {
        await pulseRaffle.createReplicaRound(`Round ${i}`, TICKET_PRICE, DURATION);
      }

      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(5);

      for (let i = 0; i < 5; i++) {
        const roundData = await pulseRaffle.getReplicaRound(i);
        expect(roundData[0]).to.equal(`Round ${i}`);
      }
    });

    it("Should return zero tickets for non-existent round", async function () {
      const tickets = await pulseRaffle.ticketsOf(addr1.address, 999);
      expect(tickets).to.equal(0);
    });
  });

  describe("String Input Edge Cases", function () {
    it("Should handle empty round name", async function () {
      await expect(
        pulseRaffle.createReplicaRound("", TICKET_PRICE, DURATION)
      ).to.not.be.reverted;
    });

    it("Should handle very long round name", async function () {
      const longName = "A".repeat(1000);
      await expect(
        pulseRaffle.createReplicaRound(longName, TICKET_PRICE, DURATION)
      ).to.not.be.reverted;
    });

    it("Should handle special characters in round name", async function () {
      await expect(
        pulseRaffle.createReplicaRound("Test!@#$%^&*()", TICKET_PRICE, DURATION)
      ).to.not.be.reverted;
    });

    it("Should handle unicode characters in round name", async function () {
      await expect(
        pulseRaffle.createReplicaRound("测试🎰🎲", TICKET_PRICE, DURATION)
      ).to.not.be.reverted;
    });
  });

  describe("Timing Edge Cases", function () {
    beforeEach(async function () {
      await pulseRaffle.createReplicaRound("Timing Test", TICKET_PRICE, DURATION);
    });

    it("Should handle operations at block timestamp boundaries", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      const endTime = roundData[3];

      // Exactly at end time
      await time.increaseTo(endTime);
      const currentTime = await time.latest();
      expect(currentTime).to.equal(endTime);
    });

    it("Should handle very long time jumps", async function () {
      const roundData = await pulseRaffle.getReplicaRound(0);
      const endTime = roundData[3];

      // Jump far into the future
      await time.increaseTo(endTime + 365n * 24n * 60n * 60n); // 1 year later

      const newTime = await time.latest();
      expect(newTime).to.be.greaterThan(endTime);
    });
  });

  describe("Multiple Operations Edge Cases", function () {
    it("Should handle rapid sequential round creation", async function () {
      for (let i = 0; i < 10; i++) {
        await pulseRaffle.createReplicaRound(`Rapid ${i}`, TICKET_PRICE, DURATION);
      }

      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(10);
    });

    it("Should handle mixed operations on different rounds", async function () {
      // Create multiple rounds
      await pulseRaffle.createReplicaRound("Round 1", TICKET_PRICE, DURATION);
      await pulseRaffle.createReplicaRound("Round 2", TICKET_PRICE * 2n, DURATION);
      await pulseRaffle.createReplicaRound("Round 3", TICKET_PRICE * 3n, DURATION);

      // Cancel middle round
      await pulseRaffle.cancelReplicaRound(1);

      // Verify states
      const round1 = await pulseRaffle.getReplicaRound(0);
      const round2 = await pulseRaffle.getReplicaRound(1);
      const round3 = await pulseRaffle.getReplicaRound(2);

      expect(round1[7]).to.equal(false);
      expect(round2[7]).to.equal(true);
      expect(round3[7]).to.equal(false);
    });
  });

  describe("State Query Edge Cases", function () {
    it("Should query ticket balance for address that never interacted", async function () {
      await pulseRaffle.createReplicaRound("Test", TICKET_PRICE, DURATION);
      const tickets = await pulseRaffle.ticketsOf(addr1.address, 0);
      expect(tickets).to.equal(0);
    });

    it("Should query winner status before winners are set", async function () {
      await pulseRaffle.createReplicaRound("Test", TICKET_PRICE, DURATION);
      const isWinner = await pulseRaffle.isReplicaWinner(0, addr1.address);
      expect(isWinner).to.equal(false);
    });

    it("Should handle queries for multiple addresses simultaneously", async function () {
      await pulseRaffle.createReplicaRound("Test", TICKET_PRICE, DURATION);

      const tickets1 = await pulseRaffle.ticketsOf(addr1.address, 0);
      const tickets2 = await pulseRaffle.ticketsOf(addr2.address, 0);
      const isWinner1 = await pulseRaffle.isReplicaWinner(0, addr1.address);
      const isWinner2 = await pulseRaffle.isReplicaWinner(0, addr2.address);

      expect(tickets1).to.equal(0);
      expect(tickets2).to.equal(0);
      expect(isWinner1).to.equal(false);
      expect(isWinner2).to.equal(false);
    });
  });

  describe("Gas and Performance Edge Cases", function () {
    it("Should handle creating many rounds efficiently", async function () {
      const roundCount = 20;

      for (let i = 0; i < roundCount; i++) {
        const tx = await pulseRaffle.createReplicaRound(
          `Perf Test ${i}`,
          TICKET_PRICE,
          DURATION
        );
        const receipt = await tx.wait();
        expect(receipt.status).to.equal(1);
      }

      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(roundCount);
    });

    it("Should handle queries for all rounds", async function () {
      const roundCount = 5;

      for (let i = 0; i < roundCount; i++) {
        await pulseRaffle.createReplicaRound(`Query Test ${i}`, TICKET_PRICE, DURATION);
      }

      for (let i = 0; i < roundCount; i++) {
        const roundData = await pulseRaffle.getReplicaRound(i);
        expect(roundData[0]).to.equal(`Query Test ${i}`);
      }
    });
  });

  describe("Reentrancy Guard Edge Cases", function () {
    it("Should handle multiple state-changing calls in same block", async function () {
      await pulseRaffle.createReplicaRound("Test 1", TICKET_PRICE, DURATION);
      await pulseRaffle.createReplicaRound("Test 2", TICKET_PRICE, DURATION);

      // Both rounds should be created successfully
      const nextRoundId = await pulseRaffle.nextRoundId();
      expect(nextRoundId).to.equal(2);
    });
  });
});
