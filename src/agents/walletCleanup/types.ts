/**
 * Types for the Wallet Cleanup Agent.
 *
 * The agent inspects a Solana wallet and returns a cleanup plan with
 * unsigned transactions. It never signs on behalf of the user.
 */

export interface WalletCleanupConfig {
  wallet: string;
  rpcUrl?: string;
  includeSpamNfts?: boolean;
  includeSpamTokens?: boolean;
  includeEmptyTokenAccounts?: boolean;
  includeDelegateRevocations?: boolean;
  includeWsolCleanup?: boolean;
  dryRunOnly?: boolean;
  maxInstructionsPerTx?: number;
}

export type FindingCategory =
  | 'spam_nft'
  | 'spam_token'
  | 'empty_token_account'
  | 'delegate'
  | 'nft_delegate'
  | 'wsol'
  | 'warning';

export type Severity = 'low' | 'medium' | 'high';

export type RecommendedAction =
  | 'burn'
  | 'close'
  | 'revoke'
  | 'unwrap'
  | 'review';

export type RiskLevel = 'low' | 'medium';

export interface CleanupFinding {
  id: string;
  category: FindingCategory;
  label: string;
  description: string;
  account: string;
  mint?: string;
  severity: Severity;
  recommendedAction: RecommendedAction;
  confidence: number;
  metadata?: Record<string, unknown>;
}

export interface ProposedTransaction {
  id: string;
  title: string;
  description: string;
  rationale: string;
  relatedFindingIds: string[];
  serializedTransaction?: string;
  instructionsSummary: string[];
  estimatedRentRecoveredLamports?: string;
  riskLevel: RiskLevel;
  requiresUserSignature: true;
}

export interface WalletCleanupResult {
  summary: string;
  findings: CleanupFinding[];
  proposedTransactions: ProposedTransaction[];
  warnings: string[];
}

// --- Chain data types used internally ---

export interface TokenAccountInfo {
  address: string;
  mint: string;
  owner: string;
  amount: bigint;
  delegate?: string;
  delegatedAmount?: bigint;
  isNative?: boolean;
  closeAuthority?: string;
}

export interface DigitalAssetInfo {
  address: string;
  mint: string;
  name: string;
  symbol: string;
  uri: string;
  collection?: {
    address: string;
    verified: boolean;
  };
  creators?: Array<{
    address: string;
    verified: boolean;
    share: number;
  }>;
  isFungible: boolean;
  delegate?: string;
  frozen: boolean;
  metadata?: Record<string, unknown>;
}

export interface WalletSnapshot {
  owner: string;
  tokenAccounts: TokenAccountInfo[];
  digitalAssets: DigitalAssetInfo[];
  solBalance: bigint;
}
