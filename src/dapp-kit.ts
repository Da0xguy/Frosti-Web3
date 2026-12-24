import { createDAppKit } from '@mysten/dapp-kit-react';
import { SuiGrpcClient } from '@mysten/sui/grpc';

const GRPC_URLS = {
  testnet: 'https://fullnode.testnet.sui.io:443',
} as const;

export const dAppKit = createDAppKit({
  networks: ['testnet'],
  defaultNetwork: 'testnet',
  // Slush encodes this name as Latin-1, so it must stay plain text. The page title it falls back to has a dash that breaks connecting.
  slushWalletConfig: { appName: 'Frosti' },
  createClient: (network) =>
    new SuiGrpcClient({
      network,
      baseUrl: GRPC_URLS[network],
    }),
});

export const WALLET_ERROR_EVENT = 'frosti:wallet-error';

/** Says what went wrong in words the player can act on. */
export function explainWalletError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/open new window/i.test(message)) return 'Your browser blocked the wallet window. Allow pop-ups for this site, then try again.';
  if (/closed the wallet window/i.test(message)) return 'The wallet window closed before you approved. Try again and approve there.';
  if (/no accounts/i.test(message)) return 'Your wallet shared no Testnet account. Switch it to Testnet or pick an account, then try again.';
  if (/reject|denied|cancel/i.test(message)) return 'The request was declined in your wallet.';
  return `Your wallet reported: ${message}`;
}

// The wallet window only says "Something went wrong", so pass the reason to the app
const connectWallet = dAppKit.connectWallet;
dAppKit.connectWallet = async (...args) => {
  try {
    return await connectWallet(...args);
  } catch (error) {
    console.error('Wallet connection failed:', error);
    window.dispatchEvent(new CustomEvent(WALLET_ERROR_EVENT, { detail: explainWalletError(error) }));
    throw error;
  }
};

declare module '@mysten/dapp-kit-react' {
  interface Register {
    dAppKit: typeof dAppKit;
  }
}
