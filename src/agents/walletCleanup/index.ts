/**
 * Wallet Cleanup Agent — main entry point.
 *
 * Takes a Solana wallet address, inspects on-chain state, classifies assets,
 * and returns a cleanup plan with unsigned transactions for the user to sign.
 *
 * Stateless, non-custodial, no background jobs.
 */
import type { WalletCleanupConfig, WalletCleanupResult, CleanupFinding } from './types.js';
import { resolveConfig } from './config.js';
import { createInspectionUmi, inspectWallet } from './inspectWallet.js';
import { classifyAssets } from './classifyAssets.js';
import { validateFindings } from './safety.js';
import { buildTransactions } from './buildTransactions.js';

export type { WalletCleanupConfig, WalletCleanupResult, CleanupFinding };
export type { ProposedTransaction } from './types.js';

export async function runWalletCleanup(
  input: WalletCleanupConfig,
): Promise<WalletCleanupResult> {
  const config = resolveConfig(input);

  // 1. Connect and inspect wallet
  const umi = createInspectionUmi(config.rpcUrl);
  const snapshot = await inspectWallet(umi, config.wallet);

  // 2. Classify assets using heuristics
  const allFindings = classifyAssets(snapshot, config);

  // 3. Run safety validation
  const { approved, reviewOnly, warnings } = validateFindings(allFindings);

  // 4. Build unsigned transactions for approved findings
  const proposedTransactions = await buildTransactions(
    umi,
    approved,
    config.wallet,
    config.maxInstructionsPerTx,
    config.dryRunOnly,
  );

  // 5. Combine all findings for the response
  const findings: CleanupFinding[] = [...approved, ...reviewOnly];

  // 6. Build summary
  const summary = buildSummary(snapshot.owner, approved, reviewOnly, proposedTransactions.length);

  return {
    summary,
    findings,
    proposedTransactions,
    warnings,
  };
}

function buildSummary(
  owner: string,
  approved: CleanupFinding[],
  reviewOnly: CleanupFinding[],
  txCount: number,
): string {
  const lines: string[] = [];
  lines.push(`Wallet cleanup scan for ${owner}`);
  lines.push('');

  if (approved.length === 0 && reviewOnly.length === 0) {
    lines.push('No cleanup opportunities found. Your wallet looks clean!');
    return lines.join('\n');
  }

  const categoryCounts = new Map<string, number>();
  for (const f of approved) {
    categoryCounts.set(f.category, (categoryCounts.get(f.category) ?? 0) + 1);
  }

  if (approved.length > 0) {
    lines.push(`Found ${approved.length} actionable item(s):`);
    for (const [category, count] of categoryCounts) {
      lines.push(`  - ${formatCategory(category)}: ${count}`);
    }
    lines.push('');
    lines.push(`Generated ${txCount} transaction(s) for your review and signature.`);
  }

  if (reviewOnly.length > 0) {
    lines.push('');
    lines.push(`${reviewOnly.length} item(s) flagged for manual review (not auto-actioned).`);
  }

  return lines.join('\n');
}

function formatCategory(category: string): string {
  const labels: Record<string, string> = {
    spam_nft: 'Spam NFTs',
    spam_token: 'Spam tokens',
    empty_token_account: 'Empty token accounts',
    delegate: 'Token delegates',
    nft_delegate: 'NFT delegates',
    wsol: 'Wrapped SOL',
    warning: 'Warnings',
  };
  return labels[category] ?? category;
}
