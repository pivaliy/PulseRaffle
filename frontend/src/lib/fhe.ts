import { bytesToHex, getAddress } from 'viem';
import type { Address } from 'viem';
import { PULSE_RAFFLE_ADDRESS } from '../constants/contracts';

type EncryptedInput = {
    add64: (value: number) => void;
    encrypt: () => Promise<{ handles: Uint8Array[]; inputProof: Uint8Array }>;
};

type RelayerInstance = {
    createEncryptedInput: (contractAddress: string, userAddress: string) => EncryptedInput;
};

type RelayerSdkModule = {
    initSDK: () => Promise<void>;
    createInstance: (config: Record<string, unknown>) => Promise<RelayerInstance>;
    SepoliaConfig: Record<string, unknown>;
};

declare global {
    interface Window {
        RelayerSDK?: RelayerSdkModule;
        relayerSDK?: RelayerSdkModule;
        ethereum?: any;
        okxwallet?: any;
    }
}

let fheInstance: RelayerInstance | null = null;
let initPromise: Promise<RelayerInstance> | null = null;

export function isFheReady(): boolean {
    return fheInstance !== null;
}

export function resetFheInstance(): void {
    fheInstance = null;
    initPromise = null;
}

function getSdk(): RelayerSdkModule {
    if (typeof window === 'undefined') {
        throw new Error('FHE SDK requires browser environment');
    }

    const sdk = window.RelayerSDK || window.relayerSDK;
    if (!sdk) {
        throw new Error('Relayer SDK not loaded. Check index.html script tag.');
    }
    return sdk;
}

function getProvider(): any {
    if (typeof window === 'undefined') return null;
    return window.ethereum || window.okxwallet?.provider || window.okxwallet || null;
}

export async function initializeFHE(): Promise<RelayerInstance> {
    if (fheInstance) {
        console.log('[FHE] Instance already exists, reusing...');
        return fheInstance;
    }
    if (initPromise) {
        console.log('[FHE] Initialization in progress, waiting...');
        return initPromise;
    }

    initPromise = (async () => {
        try {
            console.log('[FHE] Step 1: Getting provider...');
            const provider = getProvider();
            if (!provider) {
                throw new Error('No wallet provider found (window.ethereum missing)');
            }
            console.log('[FHE] Step 2: Provider found:', typeof provider);

            console.log('[FHE] Step 3: Getting SDK...');
            const sdk = getSdk();
            console.log('[FHE] Step 4: SDK found, checking components...');
            const { initSDK, createInstance, SepoliaConfig } = sdk;
            console.log('[FHE] Step 5: SDK components:', {
                hasInitSDK: typeof initSDK === 'function',
                hasCreateInstance: typeof createInstance === 'function',
                hasSepoliaConfig: !!SepoliaConfig,
            });

            console.log('[FHE] Step 6: Calling initSDK()...');
            await initSDK();
            console.log('[FHE] Step 7: initSDK() completed successfully');

            console.log('[FHE] Step 8: Creating instance with config...');
            console.log('[FHE] Config being used:', {
                hasSepoliaConfig: !!SepoliaConfig,
                sepoliaConfigKeys: Object.keys(SepoliaConfig || {}),
                hasProvider: !!provider,
                providerType: typeof provider,
            });

            // Add timeout to detect if createInstance hangs
            const instancePromise = createInstance({
                ...SepoliaConfig,
                network: provider,
            });

            // Log progress every 2 seconds
            const progressInterval = setInterval(() => {
                console.log('[FHE] Still waiting for createInstance() to complete...');
            }, 2000);

            try {
                fheInstance = await instancePromise;
                clearInterval(progressInterval);
                console.log('[FHE] Step 9: Instance created successfully');
            } catch (err) {
                clearInterval(progressInterval);
                throw err;
            }

            return fheInstance;
        } catch (err) {
            console.error('[FHE] Error during initialization:', err);
            fheInstance = null;
            initPromise = null;
            throw err;
        }
    })();

    return initPromise;
}

export async function getFheInstance(): Promise<RelayerInstance> {
    if (fheInstance) return fheInstance;
    return initializeFHE();
}

export async function encryptTicketWeight(
    weight: number,
    userAddress: Address
): Promise<{
    weightHandle: `0x${string}`;
    proof: `0x${string}`;
}> {
    if (weight < 0) {
        throw new Error('Weight must be a positive number');
    }

    console.log('[FHE] Encrypting ticket weight:', weight);
    const instance = await getFheInstance();
    const contractAddr = getAddress(PULSE_RAFFLE_ADDRESS);
    const userAddr = getAddress(userAddress);

    console.log('[FHE] Creating encrypted input for:', {
        contract: contractAddr,
        user: userAddr,
    });

    const input = instance.createEncryptedInput(contractAddr, userAddr);
    input.add64(weight);

    console.log('[FHE] Encrypting input...');
    const { handles, inputProof } = await input.encrypt();
    console.log('[FHE] Encryption complete, handles:', handles.length);

    if (!handles.length) {
        throw new Error('FHE SDK returned no handles');
    }

    return {
        weightHandle: bytesToHex(handles[0]) as `0x${string}`,
        proof: bytesToHex(inputProof) as `0x${string}`,
    };
}
