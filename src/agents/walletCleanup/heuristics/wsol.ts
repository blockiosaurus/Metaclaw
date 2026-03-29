/**
 * WSOL (Wrapped SOL) detection.
 * Identifies wrapped SOL accounts that can be unwrapped to reclaim SOL.
 */
import type { CleanupFinding, TokenAccountInfo } from '../types.js';
import { WSOL_MINT, TOKEN_ACCOUNT_RENT_LAMPORTS } from '../config.js';

export function detectWsol(
  tokenAccounts: TokenAccountInfo[],
): CleanupFinding[] {
  const findings: CleanupFinding[] = [];

  for (const account of tokenAccounts) {
    if (account.mint !== WSOL_MINT) continue;

    const totalRecoverable = account.amount + TOKEN_ACCOUNT_RENT_LAMPORTS;

    if (account.amount > 0n) {
      findings.push({
        id: `wsol-${account.address}`,
        category: 'wsol',
        label: `Wrapped SOL: ${account.amount.toString()} lamports`,
        description: `Found ${account.amount.toString()} lamports of wrapped SOL. Closing this account will unwrap the SOL back to your wallet and reclaim ~${TOKEN_ACCOUNT_RENT_LAMPORTS.toString()} lamports of rent. Total recoverable: ${totalRecoverable.toString()} lamports.`,
        account: account.address,
        mint: WSOL_MINT,
        severity: 'low',
        recommendedAction: 'unwrap',
        confidence: 0.95,
        metadata: {
          wrappedAmount: account.amount.toString(),
          rentRecoverable: TOKEN_ACCOUNT_RENT_LAMPORTS.toString(),
          totalRecoverable: totalRecoverable.toString(),
        },
      });
    } else {
      // Empty WSOL account — just close it
      findings.push({
        id: `wsol-empty-${account.address}`,
        category: 'wsol',
        label: `Empty WSOL account`,
        description: `Empty wrapped SOL account. Closing will reclaim ~${TOKEN_ACCOUNT_RENT_LAMPORTS.toString()} lamports of rent.`,
        account: account.address,
        mint: WSOL_MINT,
        severity: 'low',
        recommendedAction: 'close',
        confidence: 0.95,
        metadata: {
          rentRecoverable: TOKEN_ACCOUNT_RENT_LAMPORTS.toString(),
        },
      });
    }
  }

  return findings;
}
