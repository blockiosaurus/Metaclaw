/**
 * Spam fungible token detection heuristics.
 * Conservative: only flags tokens with very strong spam signals.
 */
import type { CleanupFinding, TokenAccountInfo, DigitalAssetInfo } from '../types.js';
import { CONFIDENCE_THRESHOLD_AUTO_TX } from '../config.js';

// Extremely small balances that are likely unsolicited airdrops
const DUST_THRESHOLD = 1000n; // Less than 1000 base units

const SPAM_TOKEN_NAME_PATTERNS = [
  /free\s*(claim|mint|airdrop)/i,
  /visit\s+\S+\.(com|xyz|io|org|net)/i,
  /\.(com|xyz|io|org|net)\s*$/i,
  /claim\s*(your|now|free)/i,
  /congratulations/i,
  /you\s*(have\s*)?(won|received)/i,
];

export function detectSpamTokens(
  tokenAccounts: TokenAccountInfo[],
  digitalAssets: DigitalAssetInfo[],
): CleanupFinding[] {
  const findings: CleanupFinding[] = [];

  // Build a lookup of asset metadata by mint
  const assetByMint = new Map<string, DigitalAssetInfo>();
  for (const asset of digitalAssets) {
    if (asset.isFungible) {
      assetByMint.set(asset.mint, asset);
    }
  }

  for (const account of tokenAccounts) {
    if (account.amount === 0n) continue; // Handled by empty account detector
    if (account.isNative) continue; // WSOL handled separately

    const asset = assetByMint.get(account.mint);
    const signals: string[] = [];
    let confidence = 0;

    // Dust-level balance
    if (account.amount <= DUST_THRESHOLD) {
      signals.push(`Very small balance: ${account.amount.toString()}`);
      confidence += 0.25;
    }

    if (asset) {
      // Check name/symbol against spam patterns
      for (const pattern of SPAM_TOKEN_NAME_PATTERNS) {
        if (pattern.test(asset.name) || pattern.test(asset.symbol)) {
          signals.push(`Name/symbol matches spam pattern`);
          confidence += 0.3;
          break;
        }
      }

      // No verified creators
      if (asset.creators && !asset.creators.some((c) => c.verified)) {
        signals.push('No verified creators');
        confidence += 0.1;
      }
    } else {
      // No metadata at all via DAS — slightly suspicious for tiny amounts
      if (account.amount <= DUST_THRESHOLD) {
        signals.push('No DAS metadata available');
        confidence += 0.1;
      }
    }

    confidence = Math.min(confidence, 1.0);

    if (confidence >= CONFIDENCE_THRESHOLD_AUTO_TX) {
      findings.push({
        id: `spam-token-${account.address}`,
        category: 'spam_token',
        label: `Likely spam token: ${asset?.name || account.mint}`,
        description: `Detected as spam token with ${Math.round(confidence * 100)}% confidence. Signals: ${signals.join('; ')}`,
        account: account.address,
        mint: account.mint,
        severity: 'medium',
        recommendedAction: 'burn',
        confidence,
        metadata: { signals, balance: account.amount.toString() },
      });
    } else if (confidence > 0.3) {
      findings.push({
        id: `spam-token-review-${account.address}`,
        category: 'spam_token',
        label: `Possibly spam token: ${asset?.name || account.mint}`,
        description: `Possible spam token with ${Math.round(confidence * 100)}% confidence. Manual review recommended.`,
        account: account.address,
        mint: account.mint,
        severity: 'low',
        recommendedAction: 'review',
        confidence,
        metadata: { signals, balance: account.amount.toString() },
      });
    }
  }

  return findings;
}
