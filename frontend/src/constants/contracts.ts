import type { Address } from "viem";

export const PULSE_RAFFLE_ADDRESS: Address = "0xC4920273F5332CFDe8561F3619Ce14910865E195";

export const PULSE_RAFFLE_ABI = [
    {
        type: "function",
        name: "createReplicaRound",
        stateMutability: "nonpayable",
        inputs: [
            { name: "name", type: "string" },
            { name: "ticketPrice", type: "uint256" },
            { name: "duration", type: "uint256" }
        ],
        outputs: [{ name: "roundId", type: "uint256" }]
    },
    {
        type: "function",
        name: "buyReplicaTicket",
        stateMutability: "payable",
        inputs: [
            { name: "roundId", type: "uint256" },
            { name: "encryptedWeight", type: "bytes32" },
            { name: "inputProof", type: "bytes" }
        ],
        outputs: []
    },
    {
        type: "function",
        name: "requestReplicaTotalWeightReveal",
        stateMutability: "nonpayable",
        inputs: [{ name: "roundId", type: "uint256" }],
        outputs: []
    },
    {
        type: "function",
        name: "finalizeReplicaWeightReveal",
        stateMutability: "nonpayable",
        inputs: [
            { name: "roundId", type: "uint256" },
            { name: "abiEncodedTotalWeight", type: "bytes" }, // Added missing params from contract view
            { name: "decryptionProof", type: "bytes" }
        ],
        outputs: []
    },
    {
        type: "function",
        name: "isWeightPubliclyDecryptable",
        stateMutability: "view",
        inputs: [{ name: "roundId", type: "uint256" }],
        outputs: [{ name: "", type: "bool" }]
    },
    {
        type: "function",
        name: "recordReplicaWinners",
        stateMutability: "nonpayable",
        inputs: [
            { name: "roundId", type: "uint256" },
            { name: "winnerAddresses", type: "address[]" },
            { name: "randomnessEvidence", type: "string" }
        ],
        outputs: []
    },
    {
        type: "function",
        name: "cancelReplicaRound",
        stateMutability: "nonpayable",
        inputs: [{ name: "roundId", type: "uint256" }],
        outputs: []
    },
    {
        type: "function",
        name: "claimReplicaPrize",
        stateMutability: "nonpayable",
        inputs: [{ name: "roundId", type: "uint256" }],
        outputs: []
    },
    {
        type: "function",
        name: "claimReplicaRefund",
        stateMutability: "nonpayable",
        inputs: [{ name: "roundId", type: "uint256" }],
        outputs: []
    },
    {
        type: "function",
        name: "getReplicaRound",
        stateMutability: "view",
        inputs: [{ name: "roundId", type: "uint256" }],
        outputs: [
            { name: "name", type: "string" },
            { name: "ticketPrice", type: "uint256" },
            { name: "startTime", type: "uint256" },
            { name: "endTime", type: "uint256" },
            { name: "prizePool", type: "uint256" },
            { name: "ticketCount", type: "uint256" },
            { name: "closed", type: "bool" },
            { name: "cancelled", type: "bool" },
            { name: "publiclyDecryptable", type: "bool" },
            { name: "totalWeightRevealed", type: "bool" },
            { name: "revealedWeight", type: "uint64" },
            { name: "randomnessEvidence", type: "string" },
            { name: "winners", type: "address[]" }
        ]
    },
    {
        type: "function",
        name: "ticketsOf",
        stateMutability: "view",
        inputs: [
            { name: "user", type: "address" },
            { name: "roundId", type: "uint256" }
        ],
        outputs: [{ name: "", type: "uint256" }]
    },
    {
        type: "function",
        name: "isReplicaWinner",
        stateMutability: "view",
        inputs: [
            { name: "roundId", type: "uint256" },
            { name: "user", type: "address" }
        ],
        outputs: [{ name: "", type: "bool" }]
    },
    {
        type: "function",
        name: "nextRoundId",
        stateMutability: "view",
        inputs: [],
        outputs: [{ name: "", type: "uint256" }]
    },
    {
        type: "event",
        name: "RoundCreated",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true },
            { name: "creator", type: "address", indexed: true },
            { name: "ticketPrice", type: "uint256", indexed: false },
            { name: "endTime", type: "uint256", indexed: false }
        ]
    },
    {
        type: "event",
        name: "TicketPurchased",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true },
            { name: "buyer", type: "address", indexed: true },
            { name: "ticketCount", type: "uint256", indexed: false }
        ]
    },
    {
        type: "event",
        name: "RevealRequested",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true },
            { name: "weightHandle", type: "bytes32", indexed: false }
        ]
    },
    {
        type: "event",
        name: "TotalWeightRevealed",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true },
            { name: "revealedWeight", type: "uint64", indexed: false }
        ]
    },
    {
        type: "event",
        name: "WinnersRecorded",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true },
            { name: "winnerCount", type: "uint256", indexed: false }
        ]
    },
    {
        type: "event",
        name: "PrizeClaimed",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true },
            { name: "winner", type: "address", indexed: true },
            { name: "amount", type: "uint256", indexed: false }
        ]
    },
    {
        type: "event",
        name: "RefundClaimed",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true },
            { name: "user", type: "address", indexed: true },
            { name: "amount", type: "uint256", indexed: false }
        ]
    },
    {
        type: "event",
        name: "RoundCancelled",
        inputs: [
            { name: "roundId", type: "uint256", indexed: true }
        ]
    },
    // Errors
    { type: "error", name: "InvalidPrice", inputs: [] },
    { type: "error", name: "InvalidDuration", inputs: [] },
    { type: "error", name: "RoundClosed", inputs: [] },
    { type: "error", name: "RoundNotFound", inputs: [] },
    { type: "error", name: "AlreadyPubliclyDecryptable", inputs: [] },
    { type: "error", name: "NotPubliclyDecryptable", inputs: [] },
    { type: "error", name: "NotCreator", inputs: [] },
    { type: "error", name: "NotReady", inputs: [] },
    { type: "error", name: "NoWinners", inputs: [] },
    { type: "error", name: "NotWinner", inputs: [] },
    { type: "error", name: "AlreadyClaimed", inputs: [] },
    { type: "error", name: "NothingToRefund", inputs: [] },
    { type: "error", name: "AlreadyCancelled", inputs: [] },
    { type: "error", name: "NotCancelled", inputs: [] },
    { type: "error", name: "AlreadyFinalized", inputs: [] }
] as const;
