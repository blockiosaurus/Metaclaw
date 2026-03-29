/**
 * Empty token account detection.
 * Identifies token accounts with zero balance that can be closed to reclaim rent.
 */
import type { CleanupFinding, TokenAccountInfo } from '../types.js';
import { TOKEN_ACCOUNT_RENT_LAMPORTS } from '../config.js';

export function detectEmptyTokenAccounts(
  tokenAccounts: TokenAccountInfo[],
  owner: string,
): CleanupFinding[] {
  const findings: CleanupFinding[] = [];

  for (const account of tokenAccounts) {
    if (account.amount !== 0n) continue;

    // Only close accounts owned by the wallet
    if (account.owner !== owner) continue;

    // Skip if there's an active delegate (might be in use)
    if (account.delegate && account.delegatedAmount && account.delegatedAmount > 0n) {
      findings.push({
        id: `empty-delegated-${account.address}`,
        category: 'empty_token_account',
        label: `Empty account with active delegate`,
        description: `Token account for mint ${account.mint} has zero balance but an active delegate. Review before closing.`,
        account: account.address,
        mint: account.mint,
        severity: 'low',
        recommendedAction: 'review',
        confidence: 0.6,
        metadata: {
          delegate: account.delegate,
          rentRecoverable: TOKEN_ACCOUNT_RENT_LAMPORTS.toString(),
        },
      });
      continue;
    }

    findings.push({
      id: `empty-account-${account.address}`,
      category: 'empty_token_account',
      label: `Empty token account: ${account.mint}`,
      description: `Token account has zero balance and can be closed to reclaim ~${TOKEN_ACCOUNT_RENT_LAMPORTS.toString()} lamports of rent.`,
      account: account.address,
      mint: account.mint,
      severity: 'low',
      recommendedAction: 'close',
      confidence: 0.95,
      metadata: {
        rentRecoverable: TOKEN_ACCOUNT_RENT_LAMPORTS.toString(),
      },
    });
  }

  return findings;
}
