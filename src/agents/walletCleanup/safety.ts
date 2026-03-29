/**
 * Safety layer for wallet cleanup.
 * Validates findings before transactions are generated.
 * Ensures no destructive action is taken below confidence thresholds.
 */
import type { CleanupFinding } from './types.js';
import { CONFIDENCE_THRESHOLD_AUTO_TX } from './config.js';

export interface SafetyResult {
  approved: CleanupFinding[];
  reviewOnly: CleanupFinding[];
  warnings: string[];
}

// Categories that produce destructive on-chain actions
const DESTRUCTIVE_ACTIONS = new Set(['burn', 'close', 'unwrap']);

export function validateFindings(findings: CleanupFinding[]): SafetyResult {
  const approved: CleanupFinding[] = [];
  const reviewOnly: CleanupFinding[] = [];
  const warnings: string[] = [];

  for (const finding of findings) {
    // Review-only findings are never auto-approved
    if (finding.recommendedAction === 'review') {
      reviewOnly.push(finding);
      continue;
    }

    // Destructive actions require high confidence
    if (DESTRUCTIVE_ACTIONS.has(finding.recommendedAction)) {
      if (finding.confidence < CONFIDENCE_THRESHOLD_AUTO_TX) {
        reviewOnly.push({
          ...finding,
          recommendedAction: 'review',
        });
        warnings.push(
          `Downgraded "${finding.label}" to review-only: confidence ${Math.round(finding.confidence * 100)}% is below threshold of ${Math.round(CONFIDENCE_THRESHOLD_AUTO_TX * 100)}%`,
        );
        continue;
      }
    }

    // Revoke actions are less destructive but still require reasonable confidence
    if (finding.recommendedAction === 'revoke' && finding.confidence < 0.5) {
      reviewOnly.push({
        ...finding,
        recommendedAction: 'review',
      });
      warnings.push(
        `Downgraded "${finding.label}" to review-only: low confidence for revocation`,
      );
      continue;
    }

    approved.push(finding);
  }

  // Add general warnings
  if (approved.some((f) => f.category === 'spam_nft')) {
    warnings.push(
      'Burning NFTs is irreversible. Please verify each NFT before signing.',
    );
  }

  if (approved.some((f) => f.category === 'spam_token')) {
    warnings.push(
      'Burning tokens is irreversible. Verify these are truly unwanted before signing.',
    );
  }

  return { approved, reviewOnly, warnings };
}
