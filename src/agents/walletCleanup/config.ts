import type { WalletCleanupConfig } from './types.js';

export const DEFAULT_RPC_URL = 'https://api.mainnet-beta.solana.com';
export const DEFAULT_MAX_INSTRUCTIONS_PER_TX = 10;
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 2_039_280n;

// Confidence thresholds for auto-generating transactions vs review-only
export const CONFIDENCE_THRESHOLD_AUTO_TX = 0.8;
export const CONFIDENCE_THRESHOLD_REVIEW = 0.4;

// Known WSOL mint
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export function resolveConfig(
  input: Partial<WalletCleanupConfig> & { wallet: string },
): Required<WalletCleanupConfig> {
  return {
    wallet: input.wallet,
    rpcUrl: input.rpcUrl ?? DEFAULT_RPC_URL,
    includeSpamNfts: input.includeSpamNfts ?? true,
    includeSpamTokens: input.includeSpamTokens ?? true,
    includeEmptyTokenAccounts: input.includeEmptyTokenAccounts ?? true,
    includeDelegateRevocations: input.includeDelegateRevocations ?? true,
    includeWsolCleanup: input.includeWsolCleanup ?? true,
    dryRunOnly: input.dryRunOnly ?? false,
    maxInstructionsPerTx: input.maxInstructionsPerTx ?? DEFAULT_MAX_INSTRUCTIONS_PER_TX,
  };
}
