/**
 * Spam NFT detection heuristics.
 * Prefers false negatives over dangerous false positives.
 */
import type { CleanupFinding, DigitalAssetInfo } from '../types.js';
import { CONFIDENCE_THRESHOLD_AUTO_TX } from '../config.js';

// Common spam patterns in NFT names/URIs
const SPAM_NAME_PATTERNS = [
  /free\s*(claim|mint|airdrop)/i,
  /claim\s*(your|free|now)/i,
  /visit\s+\S+\.(com|xyz|io|org|net)/i,
  /\.(com|xyz|io|org|net)\s*$/i,
  /airdrop.*https?:\/\//i,
  /congratulations/i,
  /you\s*(have\s*)?(won|received|earned)/i,
  /reward.*claim/i,
  /bonus.*token/i,
];

const SPAM_URI_PATTERNS = [
  /^https?:\/\/[^/]*\.(xyz|buzz|click|top|icu|gq|ml|tk)/i,
];

export function detectSpamNfts(
  assets: DigitalAssetInfo[],
): CleanupFinding[] {
  const findings: CleanupFinding[] = [];

  for (const asset of assets) {
    if (asset.isFungible) continue;

    const signals: string[] = [];
    let confidence = 0;

    // Check name against spam patterns
    for (const pattern of SPAM_NAME_PATTERNS) {
      if (pattern.test(asset.name)) {
        signals.push(`Name matches spam pattern: ${pattern.source}`);
        confidence += 0.3;
      }
    }

    // Check URI against spam patterns
    for (const pattern of SPAM_URI_PATTERNS) {
      if (pattern.test(asset.uri)) {
        signals.push(`URI matches spam pattern: ${pattern.source}`);
        confidence += 0.2;
      }
    }

    // No verified collection
    if (!asset.collection?.verified) {
      signals.push('No verified collection');
      confidence += 0.1;
    }

    // No verified creators
    const hasVerifiedCreator = asset.creators?.some((c) => c.verified);
    if (!hasVerifiedCreator) {
      signals.push('No verified creators');
      confidence += 0.15;
    }

    // Empty or missing metadata
    if (!asset.name || asset.name.trim() === '') {
      signals.push('Empty name');
      confidence += 0.1;
    }

    // Cap confidence at 1.0
    confidence = Math.min(confidence, 1.0);

    if (confidence >= CONFIDENCE_THRESHOLD_AUTO_TX) {
      findings.push({
        id: `spam-nft-${asset.mint}`,
        category: 'spam_nft',
        label: `Likely spam NFT: ${asset.name || 'Unnamed'}`,
        description: `Detected as spam with ${Math.round(confidence * 100)}% confidence. Signals: ${signals.join('; ')}`,
        account: asset.address,
        mint: asset.mint,
        severity: 'medium',
        recommendedAction: 'burn',
        confidence,
        metadata: { signals },
      });
    } else if (confidence > 0.3) {
      findings.push({
        id: `spam-nft-review-${asset.mint}`,
        category: 'spam_nft',
        label: `Possibly spam NFT: ${asset.name || 'Unnamed'}`,
        description: `Possible spam with ${Math.round(confidence * 100)}% confidence. Manual review recommended. Signals: ${signals.join('; ')}`,
        account: asset.address,
        mint: asset.mint,
        severity: 'low',
        recommendedAction: 'review',
        confidence,
        metadata: { signals },
      });
    }
  }

  return findings;
}
