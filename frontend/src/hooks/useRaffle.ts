import { useCallback, useEffect } from 'react';
import { useReadContract, useWriteContract, useAccount } from 'wagmi';
import type { Address } from 'viem';
import { PULSE_RAFFLE_ADDRESS, PULSE_RAFFLE_ABI } from '../constants/contracts';
import { encryptTicketWeight } from '../lib/fhe';

export const useRaffle = () => {
    const { address } = useAccount();
    const { writeContractAsync } = useWriteContract();

    // Read Round ID
    const { data: nextRoundId } = useReadContract({
        address: PULSE_RAFFLE_ADDRESS,
        abi: PULSE_RAFFLE_ABI,
        functionName: 'nextRoundId',
    });

    const hasRound = typeof nextRoundId === 'bigint' && nextRoundId > 0n;
    const targetRoundId = hasRound ? nextRoundId - 1n : undefined;

    // Read Round Data
    const {
        data: roundDataArray,
        refetch: refetchRound,
        status: roundStatus,
    } = useReadContract({
        address: PULSE_RAFFLE_ADDRESS,
        abi: PULSE_RAFFLE_ABI,
        functionName: 'getReplicaRound',
        args: targetRoundId !== undefined ? [targetRoundId] : undefined,
        query: { enabled: Boolean(targetRoundId !== undefined) }
    });

    const roundData = roundDataArray ? {
        name: roundDataArray[0],
        ticketPrice: roundDataArray[1],
        startTime: roundDataArray[2],
        endTime: roundDataArray[3],
        prizePool: roundDataArray[4],
        ticketCount: roundDataArray[5],
        closed: roundDataArray[6],
        cancelled: roundDataArray[7],
        publiclyDecryptable: roundDataArray[8],
        totalWeightRevealed: roundDataArray[9],
        revealedWeight: roundDataArray[10],
        randomnessEvidence: roundDataArray[11],
        winners: roundDataArray[12]
    } : undefined;

    // Read User Tickets
    const { data: userTickets, refetch: refetchTickets } = useReadContract({
        address: PULSE_RAFFLE_ADDRESS,
        abi: PULSE_RAFFLE_ABI,
        functionName: 'ticketsOf',
        args: address && targetRoundId !== undefined ? [address, targetRoundId] : undefined,
        query: { enabled: Boolean(address && targetRoundId !== undefined) }
    });

    // Winner status
    const { data: winnerStatus, refetch: refetchWinner } = useReadContract({
        address: PULSE_RAFFLE_ADDRESS,
        abi: PULSE_RAFFLE_ABI,
        functionName: 'isReplicaWinner',
        args: address && targetRoundId !== undefined ? [targetRoundId, address] : undefined,
        query: { enabled: Boolean(address && targetRoundId !== undefined) }
    });

    useEffect(() => {
        if (!refetchRound) return;
        const timer = setInterval(() => {
            refetchRound();
        }, 15000);
        return () => clearInterval(timer);
    }, [refetchRound]);

    const ensureReady = useCallback(() => {
        if (!address) {
            throw new Error('Connect your wallet before interacting with the raffle.');
        }
        if (!roundData || targetRoundId === undefined) {
            throw new Error('No active round detected yet. Please wait for data to load.');
        }
    }, [address, roundData, targetRoundId]);

    const buyTicket = useCallback(async () => {
        ensureReady();
        const walletAddress = address as Address;
        const activeRound = targetRoundId as bigint;
        const ticketPrice = roundData!.ticketPrice;

        const weight = Math.floor(Math.random() * 1000);
        const { weightHandle, proof } = await encryptTicketWeight(weight, walletAddress);

        const tx = await writeContractAsync({
            address: PULSE_RAFFLE_ADDRESS,
            abi: PULSE_RAFFLE_ABI,
            functionName: 'buyReplicaTicket',
            args: [
                activeRound,
                weightHandle,
                proof
            ],
            value: ticketPrice
        });

        await Promise.all([
            refetchRound?.(),
            refetchTickets?.()
        ]);

        return tx;
    }, [address, roundData, targetRoundId, writeContractAsync, refetchRound, refetchTickets, ensureReady]);

    const claimPrize = useCallback(async () => {
        ensureReady();
        const activeRound = targetRoundId as bigint;
        const tx = await writeContractAsync({
            address: PULSE_RAFFLE_ADDRESS,
            abi: PULSE_RAFFLE_ABI,
            functionName: 'claimReplicaPrize',
            args: [activeRound],
        });
        await Promise.all([
            refetchRound?.(),
            refetchTickets?.(),
            refetchWinner?.()
        ]);
        return tx;
    }, [ensureReady, targetRoundId, writeContractAsync, refetchRound, refetchTickets, refetchWinner]);

    const claimRefund = useCallback(async () => {
        ensureReady();
        const activeRound = targetRoundId as bigint;
        const tx = await writeContractAsync({
            address: PULSE_RAFFLE_ADDRESS,
            abi: PULSE_RAFFLE_ABI,
            functionName: 'claimReplicaRefund',
            args: [activeRound],
        });
        await Promise.all([
            refetchRound?.(),
            refetchTickets?.(),
            refetchWinner?.()
        ]);
        return tx;
    }, [ensureReady, targetRoundId, writeContractAsync, refetchRound, refetchTickets, refetchWinner]);

    return {
        currentRoundId: targetRoundId !== undefined ? Number(targetRoundId) : null,
        roundData,
        userTickets,
        buyTicket,
        refetchRound,
        refetchTickets,
        roundLoading: roundStatus === 'pending',
        isWinner: Boolean(winnerStatus),
        claimPrize,
        claimRefund
    };
};
