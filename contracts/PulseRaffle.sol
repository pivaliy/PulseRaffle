// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { FHE, euint64, externalEuint64 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Pulse Raffle - Encrypted Weight Lottery
/// @notice Each ticket carries an encrypted weight. Total weight remains confidential until FHE decryption is requested after the draw.
/// @dev Upgraded for fhEVM 0.9.1 - Relies on self-relayed public decryption + signature verification
contract PulseRaffle is ZamaEthereumConfig {
    struct Round {
        string name;
        address creator;
        uint256 ticketPrice;
        uint256 startTime;
        uint256 endTime;
        uint256 prizePool;
        uint256 ticketCount;
        bool closed;
        bool cancelled;
        bool publiclyDecryptable;
        bool totalWeightRevealed;
        uint64 revealedWeight;
        euint64 totalWeightEnc;
        bytes32 totalWeightHandle;
        string randomnessEvidence;
        address[] winners;
    }

    uint256 public constant MIN_DURATION = 10 minutes;
    uint256 public constant MAX_DURATION = 14 days;

    mapping(uint256 => Round) private rounds;
    mapping(uint256 => mapping(address => uint256)) private ticketBalances;
    mapping(uint256 => mapping(address => uint256)) private refundedTickets;
    mapping(uint256 => mapping(address => bool)) private isWinner;
    mapping(uint256 => mapping(address => bool)) private prizeClaimed;

    uint256 public nextRoundId;

    event RoundCreated(uint256 indexed roundId, address indexed creator, uint256 ticketPrice, uint256 endTime);
    event TicketPurchased(uint256 indexed roundId, address indexed buyer, uint256 ticketCount);
    event RevealRequested(uint256 indexed roundId, bytes32 weightHandle);
    event TotalWeightRevealed(uint256 indexed roundId, uint64 revealedWeight);
    event WinnersRecorded(uint256 indexed roundId, uint256 winnerCount);
    event PrizeClaimed(uint256 indexed roundId, address indexed winner, uint256 amount);
    event RefundClaimed(uint256 indexed roundId, address indexed user, uint256 amount);
    event RoundCancelled(uint256 indexed roundId);

    error InvalidPrice();
    error InvalidDuration();
    error RoundClosed();
    error RoundNotFound();
    error AlreadyPubliclyDecryptable();
    error NotPubliclyDecryptable();
    error NotCreator();
    error NotReady();
    error NoWinners();
    error NotWinner();
    error AlreadyClaimed();
    error NothingToRefund();
    error AlreadyCancelled();
    error NotCancelled();
    error AlreadyFinalized();
    error InvalidCleartext();

    modifier onlyCreator(uint256 roundId) {
        if (rounds[roundId].creator != msg.sender) revert NotCreator();
        _;
    }

    function createReplicaRound(
        string memory name,
        uint256 ticketPrice,
        uint256 duration
    ) external returns (uint256 roundId) {
        if (ticketPrice == 0) revert InvalidPrice();
        if (duration < MIN_DURATION || duration > MAX_DURATION) revert InvalidDuration();

        roundId = nextRoundId++;
        Round storage round = rounds[roundId];
        round.name = name;
        round.creator = msg.sender;
        round.ticketPrice = ticketPrice;
        round.startTime = block.timestamp;
        round.endTime = block.timestamp + duration;
        round.totalWeightEnc = FHE.asEuint64(0);
        FHE.allowThis(round.totalWeightEnc);

        emit RoundCreated(roundId, msg.sender, ticketPrice, round.endTime);
    }

    function buyReplicaTicket(
        uint256 roundId,
        externalEuint64 encryptedWeight,
        bytes calldata inputProof
    ) external payable {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        if (round.cancelled) revert AlreadyCancelled();
        if (block.timestamp >= round.endTime) revert RoundClosed();
        if (msg.value != round.ticketPrice) revert InvalidPrice();

        euint64 weight = FHE.fromExternal(encryptedWeight, inputProof);
        round.totalWeightEnc = FHE.add(round.totalWeightEnc, weight);
        FHE.allowThis(round.totalWeightEnc);
        FHE.allow(round.totalWeightEnc, round.creator);

        ticketBalances[roundId][msg.sender] += 1;
        round.ticketCount += 1;
        round.prizePool += msg.value;

        emit TicketPurchased(roundId, msg.sender, ticketBalances[roundId][msg.sender]);
    }

    function requestReplicaTotalWeightReveal(uint256 roundId) external onlyCreator(roundId) {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        if (round.cancelled) revert AlreadyCancelled();
        if (block.timestamp < round.endTime) revert RoundClosed();
        if (round.publiclyDecryptable) revert AlreadyPubliclyDecryptable();
        if (round.totalWeightRevealed) revert AlreadyFinalized();

        // fhEVM 0.9.1: Mark ciphertext as publicly decryptable so clients can self-relay decryption
        round.totalWeightEnc = FHE.makePubliclyDecryptable(round.totalWeightEnc);
        round.publiclyDecryptable = true;
        round.totalWeightHandle = FHE.toBytes32(round.totalWeightEnc);

        emit RevealRequested(roundId, round.totalWeightHandle);
    }

    function finalizeReplicaWeightReveal(
        uint256 roundId,
        bytes calldata abiEncodedTotalWeight,
        bytes calldata decryptionProof
    ) external {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        if (!round.publiclyDecryptable) revert NotPubliclyDecryptable();
        if (round.totalWeightRevealed) revert AlreadyFinalized();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = round.totalWeightHandle;
        FHE.checkSignatures(handles, abiEncodedTotalWeight, decryptionProof);

        uint64[] memory totals = abi.decode(abiEncodedTotalWeight, (uint64[]));
        if (totals.length != 1) revert InvalidCleartext();

        round.revealedWeight = totals[0];
        round.totalWeightRevealed = true;
        round.totalWeightHandle = bytes32(0);

        emit TotalWeightRevealed(roundId, round.revealedWeight);
    }

    function isWeightPubliclyDecryptable(uint256 roundId) external view returns (bool) {
        Round storage round = rounds[roundId];
        return FHE.isPubliclyDecryptable(round.totalWeightEnc);
    }

    function getTotalWeightHandle(uint256 roundId) external view returns (bytes32) {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        return round.totalWeightHandle;
    }

    function recordReplicaWinners(
        uint256 roundId,
        address[] calldata winnerAddresses,
        string calldata randomnessEvidence
    ) external onlyCreator(roundId) {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        if (round.cancelled) revert AlreadyCancelled();
        if (!round.totalWeightRevealed) revert NotReady();
        if (round.closed) revert AlreadyFinalized();

        for (uint256 i = 0; i < winnerAddresses.length; i++) {
            address winner = winnerAddresses[i];
            if (winner == address(0)) continue;
            if (!isWinner[roundId][winner]) {
                isWinner[roundId][winner] = true;
                round.winners.push(winner);
            }
        }

        round.randomnessEvidence = randomnessEvidence;
        round.closed = true;

        emit WinnersRecorded(roundId, round.winners.length);
    }

    function cancelReplicaRound(uint256 roundId) external onlyCreator(roundId) {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        if (round.cancelled) revert AlreadyCancelled();
        round.cancelled = true;
        emit RoundCancelled(roundId);
    }

    function claimReplicaPrize(uint256 roundId) external {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        if (!round.closed || round.winners.length == 0) revert NoWinners();
        if (!isWinner[roundId][msg.sender]) revert NotWinner();
        if (prizeClaimed[roundId][msg.sender]) revert AlreadyClaimed();

        uint256 payout = round.prizePool / round.winners.length;
        prizeClaimed[roundId][msg.sender] = true;
        (bool sent, ) = payable(msg.sender).call{ value: payout }("");
        require(sent, "Transfer failed");

        emit PrizeClaimed(roundId, msg.sender, payout);
    }

    function claimReplicaRefund(uint256 roundId) external {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        if (!round.cancelled) revert NotCancelled();

        uint256 owned = ticketBalances[roundId][msg.sender];
        uint256 already = refundedTickets[roundId][msg.sender];
        if (owned <= already) revert NothingToRefund();

        uint256 pending = owned - already;
        refundedTickets[roundId][msg.sender] = owned;
        uint256 payout = pending * round.ticketPrice;

        (bool sent, ) = payable(msg.sender).call{ value: payout }("");
        require(sent, "Refund transfer failed");

        emit RefundClaimed(roundId, msg.sender, payout);
    }

    function getReplicaRound(uint256 roundId)
        external
        view
        returns (
            string memory name,
            uint256 ticketPrice,
            uint256 startTime,
            uint256 endTime,
            uint256 prizePool,
            uint256 ticketCount,
            bool closed,
            bool cancelled,
            bool publiclyDecryptable,
            bool totalWeightRevealed,
            uint64 revealedWeight,
            string memory randomnessEvidence,
            address[] memory winners
        )
    {
        Round storage round = rounds[roundId];
        if (round.creator == address(0)) revert RoundNotFound();
        return (
            round.name,
            round.ticketPrice,
            round.startTime,
            round.endTime,
            round.prizePool,
            round.ticketCount,
            round.closed,
            round.cancelled,
            round.publiclyDecryptable,
            round.totalWeightRevealed,
            round.revealedWeight,
            round.randomnessEvidence,
            round.winners
        );
    }

    function ticketsOf(address user, uint256 roundId) external view returns (uint256) {
        return ticketBalances[roundId][user];
    }

    function isReplicaWinner(uint256 roundId, address user) external view returns (bool) {
        return isWinner[roundId][user];
    }

    receive() external payable {}
}
