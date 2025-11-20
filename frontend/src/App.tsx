import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount, usePublicClient } from 'wagmi';
import type { Hash } from 'viem';
import { formatEther } from 'viem';
import { AlertTriangle, Loader2, Ticket, Trophy, Timer } from 'lucide-react';
import RaffleWheel from './components/RaffleWheel';
import { useRaffle } from './hooks/useRaffle';
import clsx from 'clsx';
import { PULSE_RAFFLE_ADDRESS } from './constants/contracts';
import { NETWORK_LABEL, WALLET_CONNECT_PROJECT_ID } from './config/env';
import { MyTicketsPanel } from './components/MyTicketsPanel';
import { TxToastStack, type TxToast } from './components/TxToastStack';

function App() {
  const { isConnected } = useAccount();
  const publicClient = usePublicClient();
  const {
    roundData,
    userTickets,
    buyTicket,
    roundLoading,
    currentRoundId,
    isWinner,
    claimPrize,
    claimRefund,
  } = useRaffle();
  const [isSpinning, setIsSpinning] = useState(false);
  const [isBuying, setIsBuying] = useState(false);
  const [timeLeft, setTimeLeft] = useState('--:--:--');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [dashboardMessage, setDashboardMessage] = useState<string | null>(null);
  const [claimingPrize, setClaimingPrize] = useState(false);
  const [claimingRefund, setClaimingRefund] = useState(false);
  const [toasts, setToasts] = useState<TxToast[]>([]);

  const addToast = useCallback((toast: Omit<TxToast, 'id'>) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    return id;
  }, []);

  const updateToast = useCallback((id: string, updates: Partial<TxToast>) => {
    setToasts((prev) => prev.map((toast) => (toast.id === id ? { ...toast, ...updates } : toast)));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const trackTransaction = useCallback(
    (action: string, hash: Hash) => {
      const toastId = addToast({
        title: action,
        hash,
        status: 'pending',
        description: 'Waiting for confirmation...',
      });
      if (!publicClient) return;
      publicClient
        .waitForTransactionReceipt({ hash })
        .then(() => {
          updateToast(toastId, {
            status: 'success',
            description: 'Transaction confirmed on Sepolia.',
          });
          setTimeout(() => dismissToast(toastId), 7000);
        })
        .catch((error) => {
          updateToast(toastId, {
            status: 'error',
            description: error instanceof Error ? error.message : 'Transaction failed.',
          });
        });
    },
    [addToast, dismissToast, publicClient, updateToast]
  );

  const handleBuy = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!isConnected) {
      setErrorMessage('Connect your wallet before purchasing tickets.');
      return;
    }
    setIsBuying(true);
    setIsSpinning(true);
    try {
      const hash = await buyTicket();
      if (hash) {
        trackTransaction('Buy Ticket', hash);
      }
      setSuccessMessage('Ticket purchased! Wait for confirmations and the reveal.');
      setTimeout(() => {
        setIsSpinning(false);
      }, 2000);
    } catch (e) {
      console.error(e);
      const message = e instanceof Error ? e.message : 'Ticket purchase failed. Please try again.';
      setErrorMessage(message);
      setIsSpinning(false);
    } finally {
      setIsBuying(false);
    }
  };

  useEffect(() => {
    if (!roundData) {
      setTimeLeft('--:--:--');
      return;
    }

    const updateCountdown = () => {
      const end = Number(roundData.endTime) * 1000;
      const diff = end - Date.now();
      if (diff <= 0) {
        setTimeLeft('00:00:00');
        return;
      }
      const hours = String(Math.floor(diff / (1000 * 60 * 60))).padStart(2, '0');
      const minutes = String(Math.floor((diff / (1000 * 60)) % 60)).padStart(2, '0');
      const seconds = String(Math.floor((diff / 1000) % 60)).padStart(2, '0');
      setTimeLeft(`${hours}:${minutes}:${seconds}`);
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [roundData]);

  const stage = useMemo(() => {
    if (!roundData) return 'loading';
    if (roundData.cancelled) return 'cancelled';
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (nowSeconds < Number(roundData.endTime)) return 'sales';
    if (!roundData.publiclyDecryptable) return 'awaitingDecryptFlag';
    if (!roundData.totalWeightRevealed) return 'decrypting';
    if (!roundData.closed) return 'awaitingWinners';
    return 'complete';
  }, [roundData]);

  const phaseLabel = useMemo(() => {
    switch (stage) {
      case 'sales':
        return 'Ticket Sales Active';
      case 'awaitingDecryptFlag':
        return 'Awaiting Decryption Request';
      case 'decrypting':
        return 'Decrypting Total Weight';
      case 'awaitingWinners':
        return 'Awaiting Winners';
      case 'complete':
        return 'Payouts Available';
      case 'cancelled':
        return 'Round Cancelled';
      default:
        return roundLoading ? 'Loading...' : 'Pending';
    }
  }, [stage, roundLoading]);

  const stageDescription = useMemo(() => {
    switch (stage) {
      case 'sales':
        return 'Tickets are available until the round end time.';
      case 'awaitingDecryptFlag':
        return 'Sales ended. Waiting for the organizer to request decryption.';
      case 'decrypting':
        return 'The total encrypted weight is being decrypted via the relayer SDK.';
      case 'awaitingWinners':
        return 'Decryption finished. Winners must be recorded to enable claims.';
      case 'complete':
        return 'Winners were recorded and prizes are ready to claim.';
      case 'cancelled':
        return 'Round cancelled. Refunds are available for all tickets.';
      default:
        return 'Preparing the next round.';
    }
  }, [stage]);

  const timelineSteps = useMemo(() => {
    const statusFor = (condition: boolean, activeCondition: boolean) => {
      if (condition) return 'complete';
      if (activeCondition) return 'active';
      return 'pending';
    };

    return [
      {
        title: 'Ticket Sales',
        description: 'Submit encrypted weights and grow the prize pool.',
        status: statusFor(
          stage !== 'sales' && stage !== 'loading',
          stage === 'sales'
        ),
      },
      {
        title: 'Public Decryption',
        description: 'Organizer requests public decrypt and submits proof.',
        status: statusFor(
          Boolean(roundData?.totalWeightRevealed),
          stage === 'awaitingDecryptFlag' || stage === 'decrypting'
        ),
      },
      {
        title: 'Record Winners',
        description: 'Store randomness evidence and enable prize claims.',
        status: statusFor(
          Boolean(roundData?.closed && roundData.winners.length > 0),
          stage === 'awaitingWinners'
        ),
      },
    ];
  }, [roundData, stage]);

  const warnings: string[] = [];
  if (PULSE_RAFFLE_ADDRESS === '0x0000000000000000000000000000000000000000') {
    warnings.push('Contract address is still a placeholder. Update PULSE_RAFFLE_ADDRESS in constants/contracts.ts.');
  }
  if (WALLET_CONNECT_PROJECT_ID === 'SET_ME') {
    warnings.push('WalletConnect project ID is missing. Populate VITE_WALLETCONNECT_PROJECT_ID in your .env file.');
  }

  const prizeAvailable = Boolean(roundData && roundData.closed && roundData.winners.length > 0 && isWinner);
  const refundAvailable = Boolean(roundData && roundData.cancelled && userTickets && userTickets > 0n);

  const handleClaimPrize = async () => {
    setDashboardMessage(null);
    setErrorMessage(null);
    setSuccessMessage(null);
    setClaimingPrize(true);
    try {
      const hash = await claimPrize();
      if (hash) {
        trackTransaction('Claim Prize', hash);
      }
      setDashboardMessage('Prize claimed successfully.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to claim prize.';
      setDashboardMessage(message);
    } finally {
      setClaimingPrize(false);
    }
  };

  const handleClaimRefund = async () => {
    setDashboardMessage(null);
    setErrorMessage(null);
    setSuccessMessage(null);
    setClaimingRefund(true);
    try {
      const hash = await claimRefund();
      if (hash) {
        trackTransaction('Claim Refund', hash);
      }
      setDashboardMessage('Refund claimed successfully.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to claim refund.';
      setDashboardMessage(message);
    } finally {
      setClaimingRefund(false);
    }
  };

  return (
    <div className="min-h-screen bg-anime-dark text-white font-sans overflow-x-hidden relative">
      {/* Background Elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-anime-primary/20 rounded-full blur-[100px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-anime-secondary/20 rounded-full blur-[100px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex justify-between items-center p-6 border-b border-white/10 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-gradient-to-br from-anime-primary to-anime-accent rounded-lg rotate-3 flex items-center justify-center shadow-lg shadow-anime-primary/50">
            <Ticket className="text-white w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tighter italic bg-clip-text text-transparent bg-gradient-to-r from-anime-primary via-anime-light to-anime-accent">
            PULSE RAFFLE
          </h1>
        </div>
        <ConnectButton
          showBalance={false}
          accountStatus={{
            smallScreen: 'avatar',
            largeScreen: 'full',
          }}
        />
        <div className="flex flex-col items-end gap-1 text-right">
          <span className="text-xs uppercase tracking-[0.3em] text-white/60">Round Status</span>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-white/10 border border-white/20">
            {phaseLabel}
          </span>
          <span className="text-[11px] text-white/50">{NETWORK_LABEL}</span>
        </div>
      </header>

      {warnings.length > 0 && (
        <div className="relative z-10 px-6">
          <div className="bg-yellow-500/10 border border-yellow-400/40 rounded-2xl p-4 flex flex-col gap-2 text-sm text-yellow-100">
            <div className="flex items-center gap-2 text-yellow-200 font-semibold uppercase text-xs tracking-widest">
              <AlertTriangle className="w-4 h-4" />
              Configuration Required
            </div>
            <ul className="list-disc list-inside space-y-1">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 container mx-auto px-4 py-8 flex flex-col lg:flex-row items-center gap-12">

        {/* Left: 3D Wheel */}
        <div className="w-full lg:w-1/2 h-[500px] lg:h-[600px] relative group">
          <div className="absolute inset-0 bg-gradient-to-t from-anime-dark/80 to-transparent z-10 pointer-events-none" />
          <div className="w-full h-full border-4 border-anime-secondary/30 rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(0,204,255,0.2)] backdrop-blur-sm bg-black/20">
            <RaffleWheel spinning={isSpinning} />
          </div>

          {/* Floating Stats on Wheel */}
          <div className="absolute bottom-8 left-8 right-8 z-20 flex justify-between text-sm font-bold uppercase tracking-widest text-anime-secondary/80">
            <span>System: Online</span>
            <span>Mode: Encrypted</span>
          </div>
        </div>

        {/* Right: Controls & Stats */}
        <div className="w-full lg:w-1/2 flex flex-col gap-8">

          {/* Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-white/5 border border-white/10 p-4 rounded-xl backdrop-blur-md hover:border-anime-primary/50 transition-colors group">
              <div className="flex items-center gap-3 mb-2 text-anime-primary">
                <Trophy className="w-5 h-5 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-bold uppercase">Prize Pool</span>
              </div>
              <div className="text-2xl font-black font-mono">
                {roundData ? formatEther(roundData.prizePool) : '0.0'} ETH
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 p-4 rounded-xl backdrop-blur-md hover:border-anime-accent/50 transition-colors group">
              <div className="flex items-center gap-3 mb-2 text-anime-accent">
                <Timer className="w-5 h-5 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-bold uppercase">Time Left</span>
              </div>
              <div className="text-2xl font-black font-mono">
                {roundData ? timeLeft : '--:--:--'}
              </div>
            </div>

            <div className="col-span-2 lg:col-span-1 bg-white/5 border border-white/10 p-4 rounded-xl backdrop-blur-md">
              <div className="text-xs font-bold uppercase text-white/60 mb-1">
                Current Stage
              </div>
              <div className="text-xl font-black text-white">{phaseLabel}</div>
              <div className="text-xs text-gray-400 mt-1 space-y-1">
                <div>Round #{currentRoundId ?? '—'}</div>
                <div>{roundData ? formatNumber(roundData.ticketCount) : '0'} tickets sold</div>
              </div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 p-5 rounded-2xl space-y-4">
            <div className="text-xs uppercase text-white/60">Process Overview</div>
            <div className="flex flex-col gap-3 md:flex-row md:gap-4">
              {timelineSteps.map((step, index) => (
                <div
                  key={step.title}
                  className={clsx(
                    'flex-1 border rounded-xl p-3 text-sm',
                    step.status === 'complete' && 'border-green-400/40 bg-green-400/5',
                    step.status === 'active' && 'border-anime-primary/40 bg-anime-primary/5',
                    step.status === 'pending' && 'border-white/10 bg-white/0'
                  )}
                >
                  <div className="text-[11px] uppercase text-white/50">Step {index + 1}</div>
                  <div className="font-bold">{step.title}</div>
                  <p className="text-xs text-white/60 mt-1">{step.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Ticket Info */}
          <div className="bg-gradient-to-r from-anime-dark to-anime-primary/10 border border-anime-primary/30 p-6 rounded-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Ticket className="w-32 h-32 rotate-12" />
            </div>

            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <span className="w-2 h-8 bg-anime-primary rounded-full block" />
              Current Round
            </h2>

            <div className="space-y-2 text-gray-300 font-mono text-sm">
              <div className="flex justify-between">
                <span>Ticket Price:</span>
                <span className="text-white font-bold">{roundData ? formatEther(roundData.ticketPrice) : '0.0'} ETH</span>
              </div>
              <div className="flex justify-between">
                <span>Your Tickets:</span>
                <span className="text-anime-secondary font-bold">{userTickets ? userTickets.toString() : '0'}</span>
              </div>
              <div className="flex justify-between">
                <span>Round Ends:</span>
                <span className="text-white/80 font-bold">{roundData ? new Date(Number(roundData.endTime) * 1000).toLocaleString() : '--'}</span>
              </div>
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 p-5 rounded-2xl space-y-3 text-sm text-gray-300">
            <div className="text-xs uppercase text-white/60">FHE Ticketing Tips</div>
            <ul className="list-decimal list-inside space-y-1">
              <li>Once your wallet connects, the frontend initializes the fhEVM relayer SDK from the CDN.</li>
              <li>Every ticket generates a random weight locally, encrypts it, and only the ciphertext plus proof hits the chain.</li>
              <li>After sales close, the organizer requests public decryption, submits the proof, and then records the winners.</li>
            </ul>
            <p className="text-xs text-white/50">
              Organizers call <code className="text-anime-primary">finalizeReplicaWeightReveal</code> off-chain after getting the relayer output.
            </p>
          </div>

          {/* Action Button */}
          <button
            onClick={handleBuy}
            disabled={!isConnected || isBuying}
            className={clsx(
              "relative w-full py-6 text-2xl font-black italic uppercase tracking-wider text-white transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.98]",
              "bg-gradient-to-r from-anime-primary via-anime-light to-anime-primary bg-[length:200%_auto] animate-gradient",
              "border-4 border-transparent hover:border-white/20 rounded-xl shadow-[0_0_30px_rgba(255,0,85,0.5)]",
              "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
            )}
          >
            {isBuying ? (
              <span className="flex items-center justify-center gap-3">
                <Loader2 className="animate-spin w-8 h-8" />
                Processing...
              </span>
            ) : (
              "Buy Ticket"
            )}
          </button>

          {(errorMessage || successMessage) && (
            <div className="text-sm text-center">
              {errorMessage && <p className="text-red-400">{errorMessage}</p>}
              {successMessage && <p className="text-green-400">{successMessage}</p>}
            </div>
          )}

          {/* Footer / Debug */}
          <div className="text-center text-xs text-gray-500 font-mono space-y-1">
            <div>Contract: {roundData ? 'Connected' : 'Loading...'}</div>
            <div>Address: {PULSE_RAFFLE_ADDRESS}</div>
          </div>

        </div>
      </main>

      <MyTicketsPanel
        isConnected={isConnected}
        currentRoundId={currentRoundId}
        ticketCount={userTickets}
        stageLabel={phaseLabel}
        stageDescription={stageDescription}
        prizeAvailable={prizeAvailable}
        refundAvailable={refundAvailable}
        isWinner={isWinner}
        onClaimPrize={handleClaimPrize}
        onClaimRefund={handleClaimRefund}
        claimingPrize={claimingPrize}
        claimingRefund={claimingRefund}
        lastActionMessage={dashboardMessage}
      />
      <TxToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

const formatNumber = (value: bigint) => {
  if (value < 1000n) return value.toString();
  const num = Number(value);
  if (num >= 1000000) {
    return `${(num / 1000000).toFixed(1)}M`;
  }
  return `${(num / 1000).toFixed(1)}K`;
};

export default App;
