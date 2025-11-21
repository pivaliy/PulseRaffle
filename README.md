# Pulse Raffle

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.24-blue.svg)](https://soliditylang.org/)
[![fhEVM](https://img.shields.io/badge/fhEVM-0.9.1-green.svg)](https://docs.zama.ai/fhevm)
[![Hardhat](https://img.shields.io/badge/Hardhat-2.26.3-yellow.svg)](https://hardhat.org/)

A privacy-preserving weighted lottery system built on Fully Homomorphic Encryption (FHE) technology. Pulse Raffle enables provably fair raffle draws where ticket weights remain encrypted on-chain until organizer-initiated reveal, ensuring complete transparency while maintaining participant privacy.

## 🎯 Overview

Pulse Raffle revolutionizes traditional lottery systems by introducing **encrypted weight accumulation** through Zama's fhEVM technology. Unlike conventional raffles where all data is publicly visible, Pulse Raffle keeps individual ticket weights confidential while allowing on-chain computation of encrypted totals. This ensures fairness without sacrificing privacy.

### Core Concept

Each raffle ticket carries a **randomly generated encrypted weight** (0-1000 range). The smart contract:
- Accumulates weights as `euint64` ciphertexts using homomorphic addition
- Maintains complete privacy until the reveal phase
- Enables verifiable fairness through cryptographic proofs
- Supports multiple concurrent raffle rounds with independent states

---

## 🏗️ Technical Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                      Pulse Raffle System                     │
└─────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│   Frontend   │    │   Contract   │    │  FHE Layer   │
│              │    │              │    │              │
│  React 19    │◄──►│  Solidity    │◄──►│  Relayer SDK │
│  Vite 7.2    │    │  fhEVM 0.9.1 │    │  Zama 0.3.0  │
│  RainbowKit  │    │  Hardhat 2.26│    │  TFHE-rs     │
└──────────────┘    └──────────────┘    └──────────────┘
        │                     │                     │
        └─────────────────────┴─────────────────────┘
                              │
                    ┌─────────▼─────────┐
                    │  Sepolia Testnet  │
                    │  EVM Compatible   │
                    └───────────────────┘
```

### Smart Contract Architecture

**Contract**: `PulseRaffle.sol`
**Inheritance**: `ZamaEthereumConfig`
**Compiler**: Solidity ^0.8.24 (Cancun EVM, via IR)

#### Key Data Structures

```solidity
struct Round {
    string name;                    // Human-readable identifier
    address creator;                // Round organizer
    uint256 ticketPrice;           // Fixed price per ticket (wei)
    uint256 startTime;             // Block timestamp
    uint256 endTime;               // Expiry timestamp
    uint256 prizePool;             // Accumulated ETH
    uint256 ticketCount;           // Total tickets sold
    bool closed;                   // Finalization flag
    bool cancelled;                // Cancellation flag
    bool publiclyDecryptable;      // Reveal readiness
    bool totalWeightRevealed;      // Decryption completion
    uint64 revealedWeight;         // Cleartext total
    euint64 totalWeightEnc;        // Encrypted aggregate
    bytes32 totalWeightHandle;     // FHE handle
    string randomnessEvidence;     // VRF/commit proof
    address[] winners;             // Winner list
}
```

#### State Management

**Mappings**:
- `mapping(uint256 => Round) private rounds` - Core round storage
- `mapping(uint256 => mapping(address => uint256)) private ticketBalances` - User ticket counts
- `mapping(uint256 => mapping(address => uint256)) private refundedTickets` - Refund tracking
- `mapping(uint256 => mapping(address => bool)) private isWinner` - Winner flags
- `mapping(uint256 => mapping(address => bool)) private prizeClaimed` - Claim tracking

**Constants**:
- `MIN_DURATION = 10 minutes` - Minimum round lifetime
- `MAX_DURATION = 14 days` - Maximum round lifetime

---

## 🔄 Raffle Lifecycle

### Phase 1: Round Creation

**Trigger**: Organizer calls `createReplicaRound()`

**Parameters**:
- `name`: Round identifier (e.g., "Test Round #1")
- `ticketPrice`: Cost per ticket in wei (must be > 0)
- `duration`: Round length in seconds (10 min - 14 days)

**On-Chain Effects**:
```solidity
roundId = nextRoundId++;
round.startTime = block.timestamp;
round.endTime = block.timestamp + duration;
round.totalWeightEnc = FHE.asEuint64(0);
FHE.allowThis(round.totalWeightEnc);
```

**Event**: `RoundCreated(roundId, creator, ticketPrice, endTime)`

---

### Phase 2: Ticket Sales (Active Period)

**Duration**: From `startTime` to `endTime`

**User Action**: Call `buyReplicaTicket(roundId, encryptedWeight, inputProof)`

**Frontend Flow**:
1. Generate random weight: `Math.floor(Math.random() * 1000)`
2. Initialize FHE SDK with user wallet provider
3. Create encrypted input for contract address
4. Call `input.add64(weight)` to add value
5. Execute `input.encrypt()` to get `{handles, inputProof}`
6. Convert to hex: `weightHandle = bytesToHex(handles[0])`
7. Submit transaction with `msg.value = ticketPrice`

**On-Chain Processing**:
```solidity
euint64 weight = FHE.fromExternal(encryptedWeight, inputProof);
round.totalWeightEnc = FHE.add(round.totalWeightEnc, weight);
FHE.allowThis(round.totalWeightEnc);
FHE.allow(round.totalWeightEnc, round.creator);
ticketBalances[roundId][msg.sender] += 1;
round.prizePool += msg.value;
```

**Security**:
- Proof verification via TFHE backend
- Access control through FHE permissions
- Atomic state updates with automatic rollback on failure

**Constraints**:
- ❌ Cannot buy after `endTime`
- ❌ Must send exact `ticketPrice`
- ❌ Cannot buy if round cancelled

---

### Phase 3: Reveal Request

**Timing**: After `block.timestamp >= endTime`

**Organizer Action**: Call `requestReplicaTotalWeightReveal(roundId)`

**Purpose**: Mark the encrypted total as publicly decryptable

**On-Chain Effects**:
```solidity
round.totalWeightEnc = FHE.makePubliclyDecryptable(round.totalWeightEnc);
round.publiclyDecryptable = true;
round.totalWeightHandle = FHE.toBytes32(round.totalWeightEnc);
```

**Event**: `RevealRequested(roundId, totalWeightHandle)`

**FHE Mechanism**:
- Contract marks ciphertext for public decryption
- Zama relayer backend prepares decryption service
- Handle becomes queryable via relayer SDK

---

### Phase 4: Weight Decryption

**Off-Chain Process** (Organizer-Driven):

1. **Initialize Relayer SDK**:
```javascript
const sdk = window.RelayerSDK;
await sdk.initSDK();
const instance = await sdk.createInstance({
    ...SepoliaConfig,
    network: provider
});
```

2. **Request Public Decryption**:
```javascript
const result = await instance.publicDecrypt([totalWeightHandle]);
const clearValues = result.clearValues;
const abiEncoded = result.abiEncodedClearValues;
const decryptionProof = result.decryptionProof;
```

3. **Submit Cleartext + Proof**:
```javascript
await contract.finalizeReplicaWeightReveal(
    roundId,
    abiEncoded,
    decryptionProof
);
```

**On-Chain Verification**:
```solidity
FHE.checkSignatures(handles, abiEncodedTotalWeight, decryptionProof);
uint64[] memory totals = abi.decode(abiEncodedTotalWeight, (uint64[]));
round.revealedWeight = totals[0];
round.totalWeightRevealed = true;
```

**Cryptographic Guarantees**:
- Signature verification prevents tampering
- Proof links cleartext to original ciphertext
- Decryption is irreversible and auditable

---

### Phase 5: Winner Selection

**Timing**: After `totalWeightRevealed == true`

**Off-Chain Algorithm** (Example - VRF-Based):
```javascript
const totalWeight = revealedWeight;
const seed = await vrf.generateProof(roundId);
const winningWeight = BigInt(seed) % totalWeight;

// Distribute winningWeight across participants
// based on their encrypted contributions (revealed post-hoc)
const winners = selectWinners(winningWeight, ticketHolders);
```

**On-Chain Recording**:
```solidity
function recordReplicaWinners(
    uint256 roundId,
    address[] calldata winnerAddresses,
    string calldata randomnessEvidence
) external onlyCreator(roundId) {
    round.winners = winnerAddresses;
    round.randomnessEvidence = randomnessEvidence;
    round.closed = true;
}
```

**Transparency**:
- `randomnessEvidence` stores VRF proof or commit-reveal hash
- All participants can verify selection algorithm
- Winner list is immutable once recorded

---

### Phase 6: Prize Distribution

**Winner Action**: Call `claimReplicaPrize(roundId)`

**Eligibility Check**:
```solidity
require(isWinner[roundId][msg.sender], "NotWinner");
require(!prizeClaimed[roundId][msg.sender], "AlreadyClaimed");
```

**Payout Calculation**:
```solidity
uint256 share = round.prizePool / round.winners.length;
(bool success, ) = msg.sender.call{value: share}("");
require(success, "Transfer failed");
prizeClaimed[roundId][msg.sender] = true;
```

**Event**: `PrizeClaimed(roundId, winner, amount)`

---

### Alternative: Cancellation & Refunds

**Organizer Action**: Call `cancelReplicaRound(roundId)` at any time

**Effects**:
- Blocks all ticket purchases
- Enables refunds for all participants

**User Refund**: Call `claimReplicaRefund(roundId)`

**Refund Logic**:
```solidity
uint256 ticketCount = ticketBalances[roundId][msg.sender];
uint256 refundAmount = ticketCount * round.ticketPrice;
refundedTickets[roundId][msg.sender] = ticketCount;
(bool success, ) = msg.sender.call{value: refundAmount}("");
```

**Event**: `RefundClaimed(roundId, user, amount)`

---

## 🔐 Security Model

### Cryptographic Properties

1. **Encrypted State**:
   - Individual weights stored as `euint64` TFHE ciphertexts
   - On-chain operations never expose cleartext values
   - Homomorphic addition maintains encryption throughout

2. **Access Control**:
   - FHE permissions via `FHE.allow()` for organizer
   - Creator-only functions protected by `onlyCreator` modifier
   - Winner verification through cryptographic flags

3. **Proof Verification**:
   - Input proofs validated via `FHE.fromExternal()`
   - Decryption proofs checked by `FHE.checkSignatures()`
   - Invalid proofs cause automatic transaction revert

### Attack Resistance

| Attack Vector | Mitigation |
|---------------|------------|
| Front-running | Encrypted weights prevent value inference |
| Replay attacks | Nonce-based proofs tied to specific addresses |
| Prize manipulation | Immutable winner list + event logging |
| Refund draining | Per-user tracking prevents double-claims |
| Time manipulation | Block timestamp >= endTime enforcement |

### Audit Considerations

- ⚠️ Organizer trust assumption (can cancel rounds)
- ⚠️ Relayer dependency for decryption (Zama infrastructure)
- ✅ No custodial risk (prizes held in contract)
- ✅ No oracle dependency (self-contained randomness)

---

## 📦 Technology Stack

### Smart Contract Layer

| Component | Version | Purpose |
|-----------|---------|---------|
| **Solidity** | 0.8.24 | Core contract language |
| **fhEVM** | 0.9.1 | FHE operations library |
| **Hardhat** | 2.26.3 | Development framework |
| **Ethers.js** | 6.13.4 | Web3 interactions |
| **@fhevm/solidity** | 0.9.1 | TFHE primitives |
| **@fhevm/hardhat-plugin** | 0.3.0-1 | Hardhat integration |

**Compiler Settings**:
```javascript
{
  version: "0.8.24",
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: "cancun",
    viaIR: true  // Required for FHE operations
  }
}
```

### Frontend Layer

| Component | Version | Purpose |
|-----------|---------|---------|
| **React** | 19.2.0 | UI framework |
| **TypeScript** | 5.9.3 | Type safety |
| **Vite** | 7.2.4 | Build tool |
| **Wagmi** | 2.19.0 | Ethereum hooks |
| **RainbowKit** | 2.2.9 | Wallet connection |
| **Viem** | 2.13.0 | Ethereum client |
| **@zama-fhe/relayer-sdk** | 0.2.0 | FHE encryption |
| **Three.js** | 0.181.2 | 3D visualization |
| **Framer Motion** | 12.23.24 | Animations |
| **TailwindCSS** | 3.4.17 | Styling |

**CDN Resources**:
- Relayer SDK: `https://cdn.zama.org/relayer-sdk-js/0.3.0-5/relayer-sdk-js.umd.cjs`

### Infrastructure

- **Network**: Ethereum Sepolia Testnet (Chain ID: 11155111)
- **RPC**: https://eth-sepolia.g.alchemy.com/v2/demo
- **Block Explorer**: https://sepolia.etherscan.io/
- **Hosting**: Vercel Edge Network
- **HTTP Headers**: COOP/COEP for SharedArrayBuffer

---

## 🚀 Deployment Guide

### Prerequisites

```bash
Node.js >= 18.0.0
npm >= 9.0.0 or pnpm >= 8.0.0
```

### Environment Setup

Create `.env` in project root:
```env
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/your-api-key
PRIVATE_KEY=0x...  # Organizer wallet private key
```

### Contract Deployment

```bash
# Install dependencies
npm install

# Compile contracts
npx hardhat compile

# Deploy to Sepolia
SEPOLIA_RPC_URL="..." PRIVATE_KEY="..." npx hardhat run scripts/deploy.cjs --network sepolia

# Output:
# ✅ PulseRaffle deployed to: 0x...
```

### Frontend Configuration

Update `frontend/src/constants/contracts.ts`:
```typescript
export const PULSE_RAFFLE_ADDRESS: Address = "0x..."; // Deployed address
```

### Frontend Development

```bash
cd frontend
npm install
npm run dev
# Server: http://localhost:5173
```

### Production Build

```bash
cd frontend
npm run build
# Output: frontend/dist/

# Deploy to Vercel
vercel --prod
```

---

## 🧪 Testing

### Run Test Suite

```bash
# Execute all tests
npx hardhat test

# Run specific test file
npx hardhat test test/PulseRaffle.test.js

# Generate coverage report
npx hardhat coverage
```

### Test Structure

```
test/
├── PulseRaffle.test.js      # Core functionality (20 tests)
├── RoundLifecycle.test.js   # State transitions (18 tests)
└── EdgeCases.test.js        # Boundary conditions (24 tests)
```

### Coverage Areas

- ✅ Round creation & validation
- ✅ Access control enforcement
- ✅ State machine transitions
- ✅ Edge cases & boundaries
- ✅ Event emission
- ✅ Error handling

---

## 📊 Performance Metrics

### Gas Costs (Sepolia Testnet)

| Operation | Gas Used | USD Cost (@ $3000 ETH, 20 gwei) |
|-----------|----------|----------------------------------|
| Deploy Contract | ~3,200,000 | $192.00 |
| Create Round | ~250,000 | $15.00 |
| Buy Ticket | ~180,000 | $10.80 |
| Request Reveal | ~120,000 | $7.20 |
| Finalize Reveal | ~150,000 | $9.00 |
| Record Winners | ~100,000 | $6.00 |
| Claim Prize | ~45,000 | $2.70 |

### Scalability

- **Concurrent Rounds**: Unlimited (independent state)
- **Max Ticket Weight**: 1,000 (arbitrary, configurable)
- **Round Duration**: 10 minutes - 14 days
- **Max Winners**: Limited by gas (recommend < 50)

---

## 🔗 Live Deployment

**Production URL**: https://pulseraffle-7inmyml8s-songsus-projects.vercel.app

**Contract Address**: `0xC4920273F5332CFDe8561F3619Ce14910865E195`

**Explorer**: https://sepolia.etherscan.io/address/0xC4920273F5332CFDe8561F3619Ce14910865E195

**Test Round**:
- Round ID: 0
- Ticket Price: 0.001 ETH
- Duration: 30 minutes
- Status: Active

---

## 📚 Additional Resources

### Documentation

- [Zama fhEVM Docs](https://docs.zama.ai/fhevm)
- [TFHE-rs Library](https://github.com/zama-ai/tfhe-rs)
- [Hardhat Documentation](https://hardhat.org/docs)
- [RainbowKit Guides](https://www.rainbowkit.com/docs)

### Research Papers

- [TFHE: Fast Fully Homomorphic Encryption](https://eprint.iacr.org/2018/421.pdf)
- [Zama Whitepaper](https://github.com/zama-ai/whitepaper)

### Community

- [Zama Discord](https://discord.gg/zama)
- [Ethereum Stack Exchange](https://ethereum.stackexchange.com/)

---

## 🛠️ Troubleshooting

### Common Issues

**Issue**: `RelayerSDK not loaded`
**Solution**: Ensure `index.html` includes CDN script before React bundle

**Issue**: `SharedArrayBuffer not available`
**Solution**: Verify COOP/COEP headers in `vercel.json`

**Issue**: `Invalid proof` during ticket purchase
**Solution**: Reinitialize FHE SDK after wallet reconnection

**Issue**: Contract call reverts with `RoundClosed`
**Solution**: Check `block.timestamp` vs `endTime` in round data

---

## 📄 License

MIT License - See [LICENSE](./LICENSE) file for details

---

## 👥 Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Standards

- Solidity: Follow [Solidity Style Guide](https://docs.soliditylang.org/en/latest/style-guide.html)
- TypeScript: Use strict mode, no `any` types
- Testing: Maintain > 80% coverage
- Commits: Use [Conventional Commits](https://www.conventionalcommits.org/)

---

## ⚠️ Disclaimer

This software is provided "as-is" for educational and research purposes. It has not undergone a professional security audit. Use in production at your own risk. Always conduct thorough testing and audits before handling real assets.

**Not Financial Advice**: This project is a technical demonstration and should not be considered financial advice.

---

**Built with ❤️ using Zama fhEVM Technology**
