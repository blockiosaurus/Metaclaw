/**
 * Asset classification coordinator.
 * Runs all heuristic detectors and aggregates findings.
 */
import type { CleanupFinding, WalletSnapshot } from './types.js';
import type { WalletCleanupConfig } from './types.js';
import { detectSpamNfts } from './heuristics/spamNft.js';
import { detectSpamTokens } from './heuristics/spamToken.js';
import { detectEmptyTokenAccounts } from './heuristics/emptyTokenAccount.js';
import { detectDelegates } from './heuristics/delegates.js';
import { detectWsol } from './heuristics/wsol.js';

export function classifyAssets(
  snapshot: WalletSnapshot,
  config: Required<WalletCleanupConfig>,
): CleanupFinding[] {
  const findings: CleanupFinding[] = [];

  if (config.includeSpamNfts) {
    findings.push(...detectSpamNfts(snapshot.digitalAssets));
  }

  if (config.includeSpamTokens) {
    findings.push(
      ...detectSpamTokens(snapshot.tokenAccounts, snapshot.digitalAssets),
    );
  }

  if (config.includeEmptyTokenAccounts) {
    findings.push(
      ...detectEmptyTokenAccounts(snapshot.tokenAccounts, snapshot.owner),
    );
  }

  if (config.includeDelegateRevocations) {
    findings.push(
      ...detectDelegates(snapshot.tokenAccounts, snapshot.digitalAssets),
    );
  }

  if (config.includeWsolCleanup) {
    findings.push(...detectWsol(snapshot.tokenAccounts));
  }

  return findings;
}
