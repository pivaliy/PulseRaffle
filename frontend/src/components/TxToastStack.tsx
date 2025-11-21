import type { Hash } from "viem";
import clsx from "clsx";

export type TxToastStatus = "pending" | "success" | "error";

export type TxToast = {
    id: string;
    title: string;
    description?: string;
    hash?: Hash;
    status: TxToastStatus;
};

type TxToastStackProps = {
    toasts: TxToast[];
    onDismiss: (id: string) => void;
};

export function TxToastStack({ toasts, onDismiss }: TxToastStackProps) {
    if (toasts.length === 0) return null;

    return (
        <div className="fixed bottom-6 right-6 flex flex-col gap-3 z-50 max-w-sm">
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    className={clsx(
                        "rounded-2xl border px-4 py-3 shadow-lg backdrop-blur-md text-white",
                        toast.status === "pending" && "bg-blue-600/30 border-blue-400/60",
                        toast.status === "success" && "bg-green-600/20 border-green-300/40",
                        toast.status === "error" && "bg-red-600/20 border-red-400/50"
                    )}
                >
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <div className="text-sm font-semibold">{toast.title}</div>
                            {toast.description && (
                                <div className="text-xs text-white/70 mt-1">{toast.description}</div>
                            )}
                            {toast.hash && (
                                <a
                                    href={`https://sepolia.etherscan.io/tx/${toast.hash}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-1 inline-flex text-xs text-white/80 hover:text-white underline decoration-dashed"
                                >
                                    View on Etherscan
                                </a>
                            )}
                        </div>
                        <button
                            onClick={() => onDismiss(toast.id)}
                            className="text-xs uppercase tracking-wide text-white/70 hover:text-white"
                        >
                            Close
                        </button>
                    </div>
                </div>
            ))}
        </div>
    );
}
