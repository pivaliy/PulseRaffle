import clsx from "clsx";
import type { ReactNode } from "react";

type MyTicketsPanelProps = {
    isConnected: boolean;
    currentRoundId: number | null;
    ticketCount?: bigint;
    stageLabel: string;
    stageDescription: string;
    prizeAvailable: boolean;
    refundAvailable: boolean;
    isWinner: boolean;
    onClaimPrize: () => Promise<unknown>;
    onClaimRefund: () => Promise<unknown>;
    claimingPrize: boolean;
    claimingRefund: boolean;
    lastActionMessage?: ReactNode;
};

export function MyTicketsPanel({
    isConnected,
    currentRoundId,
    ticketCount,
    stageLabel,
    stageDescription,
    prizeAvailable,
    refundAvailable,
    isWinner,
    onClaimPrize,
    onClaimRefund,
    claimingPrize,
    claimingRefund,
    lastActionMessage,
}: MyTicketsPanelProps) {
    if (!isConnected) {
        return (
            <section className="mt-12 px-4">
                <div className="max-w-4xl mx-auto bg-white/5 border border-white/10 rounded-3xl p-8 text-center text-white/70">
                    Connect your wallet to view your ticket history and manage payouts.
                </div>
            </section>
        );
    }

    const ticketDisplay = ticketCount !== undefined ? ticketCount.toString() : "0";

    return (
        <section className="mt-12 px-4">
            <div className="max-w-5xl mx-auto bg-black/40 border border-white/10 rounded-3xl p-6 lg:p-10">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 mb-6">
                    <div>
                        <p className="text-xs uppercase tracking-[0.3em] text-white/50">Personal Dashboard</p>
                        <h2 className="text-3xl font-black text-white tracking-tight">My Tickets</h2>
                        <p className="text-sm text-white/60 mt-2 max-w-2xl">
                            Track the current round, monitor prize eligibility, and claim refunds when a round is cancelled.
                        </p>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-right">
                        <div className="text-xs uppercase text-white/50">Round</div>
                        <div className="text-2xl font-black text-white">#{currentRoundId ?? "—"}</div>
                        <div className="text-xs text-white/60 mt-1">{stageLabel}</div>
                    </div>
                </div>

                <div className="grid gap-5 lg:grid-cols-3">
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col gap-2">
                        <div className="text-xs uppercase text-white/50">Tickets This Round</div>
                        <div className="text-4xl font-black text-white">{ticketDisplay}</div>
                        <p className="text-sm text-white/60">
                            Purchases recorded per round. Buy additional tickets in the main panel.
                        </p>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col gap-2">
                        <div className="text-xs uppercase text-white/50">Stage Details</div>
                        <div className="text-lg font-semibold text-white">{stageLabel}</div>
                        <p className="text-sm text-white/60">{stageDescription}</p>
                    </div>

                    <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col gap-2">
                        <div className="text-xs uppercase text-white/50">Winner Status</div>
                        <div className={clsx("text-lg font-semibold", isWinner ? "text-green-300" : "text-white/80")}>
                            {isWinner ? "You are on the winner list." : "No winning ticket recorded yet."}
                        </div>
                        <p className="text-sm text-white/60">
                            Winner data is updated after the organizer finalizes the draw.
                        </p>
                    </div>
                </div>

                <div className="mt-8 grid gap-5 lg:grid-cols-2">
                    <ActionCard
                        title="Claim Prize"
                        description="If you have a winning ticket, claim your portion of the prize pool."
                        buttonLabel={isWinner ? "Claim Prize" : "Await Winner Reveal"}
                        disabled={!prizeAvailable || claimingPrize}
                        onClick={onClaimPrize}
                        loading={claimingPrize}
                        status={prizeAvailable ? "Ready" : "Unavailable"}
                    />
                    <ActionCard
                        title="Claim Refund"
                        description="If a round is cancelled, tickets are fully refundable."
                        buttonLabel="Claim Refund"
                        disabled={!refundAvailable || claimingRefund}
                        onClick={onClaimRefund}
                        loading={claimingRefund}
                        status={refundAvailable ? "Available" : "Unavailable"}
                    />
                </div>

                {lastActionMessage && (
                    <div className="mt-6 text-sm text-white/70 text-center">
                        {lastActionMessage}
                    </div>
                )}
            </div>
        </section>
    );
}

type ActionCardProps = {
    title: string;
    description: string;
    buttonLabel: string;
    disabled: boolean;
    onClick: () => Promise<unknown>;
    loading: boolean;
    status: "Ready" | "Unavailable" | "Available";
};

function ActionCard({ title, description, buttonLabel, disabled, onClick, loading, status }: ActionCardProps) {
    return (
        <div className="bg-black/30 border border-white/10 rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
                <span className="text-lg font-semibold text-white">{title}</span>
                <span
                    className={clsx(
                        "text-xs px-2 py-1 rounded-full",
                        status === "Ready" || status === "Available"
                            ? "bg-green-400/20 text-green-200"
                            : "bg-white/10 text-white/60"
                    )}
                >
                    {status}
                </span>
            </div>
            <p className="text-sm text-white/60">{description}</p>
            <button
                onClick={onClick}
                disabled={disabled}
                className={clsx(
                    "mt-auto w-full py-3 rounded-xl font-semibold text-sm transition-all",
                    "bg-white/10 border border-white/20 hover:bg-white/20",
                    "disabled:opacity-40 disabled:cursor-not-allowed"
                )}
            >
                {loading ? "Processing..." : buttonLabel}
            </button>
        </div>
    );
}
