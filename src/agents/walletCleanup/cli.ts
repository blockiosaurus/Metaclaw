#!/usr/bin/env npx tsx
/**
 * CLI entry point for the wallet cleanup agent.
 * Usage: npx tsx src/agents/walletCleanup/cli.ts --wallet <PUBKEY> [options]
 */
import { parseArgs } from 'node:util';
import { runWalletCleanup } from './index.js';

async function main() {
  const { values } = parseArgs({
    options: {
      wallet: { type: 'string', short: 'w' },
      'rpc-url': { type: 'string', short: 'r' },
      'dry-run': { type: 'boolean', default: false },
      'no-spam-nfts': { type: 'boolean', default: false },
      'no-spam-tokens': { type: 'boolean', default: false },
      'no-empty-accounts': { type: 'boolean', default: false },
      'no-delegates': { type: 'boolean', default: false },
      'no-wsol': { type: 'boolean', default: false },
      'max-ix-per-tx': { type: 'string' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    strict: true,
  });

  if (values.help || !values.wallet) {
    console.log(`
Wallet Cleanup Agent — Scan a Solana wallet and generate cleanup transactions.

Usage:
  npx tsx src/agents/walletCleanup/cli.ts --wallet <PUBKEY> [options]

Options:
  -w, --wallet <PUBKEY>     Solana wallet address (required)
  -r, --rpc-url <URL>       RPC endpoint (default: mainnet-beta)
      --dry-run             Show findings without generating transactions
      --no-spam-nfts        Skip spam NFT detection
      --no-spam-tokens      Skip spam token detection
      --no-empty-accounts   Skip empty token account detection
      --no-delegates        Skip delegate revocation detection
      --no-wsol             Skip WSOL cleanup detection
      --max-ix-per-tx <N>   Max instructions per transaction (default: 10)
      --json                Output raw JSON instead of formatted text
  -h, --help                Show this help
`);
    process.exit(values.help ? 0 : 1);
  }

  const result = await runWalletCleanup({
    wallet: values.wallet,
    rpcUrl: values['rpc-url'],
    dryRunOnly: values['dry-run'],
    includeSpamNfts: !values['no-spam-nfts'],
    includeSpamTokens: !values['no-spam-tokens'],
    includeEmptyTokenAccounts: !values['no-empty-accounts'],
    includeDelegateRevocations: !values['no-delegates'],
    includeWsolCleanup: !values['no-wsol'],
    maxInstructionsPerTx: values['max-ix-per-tx']
      ? parseInt(values['max-ix-per-tx'], 10)
      : undefined,
  });

  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  // Formatted output
  console.log('='.repeat(60));
  console.log(result.summary);
  console.log('='.repeat(60));

  if (result.warnings.length > 0) {
    console.log('\nWarnings:');
    for (const w of result.warnings) {
      console.log(`  ⚠ ${w}`);
    }
  }

  if (result.findings.length > 0) {
    console.log('\nFindings:');
    for (const f of result.findings) {
      const action = f.recommendedAction === 'review' ? '[REVIEW]' : `[${f.recommendedAction.toUpperCase()}]`;
      console.log(`  ${action} ${f.label}`);
      console.log(`    ${f.description}`);
      console.log(`    Account: ${f.account}`);
      if (f.mint) console.log(`    Mint: ${f.mint}`);
      console.log(`    Confidence: ${Math.round(f.confidence * 100)}%`);
      console.log('');
    }
  }

  if (result.proposedTransactions.length > 0) {
    console.log('Proposed Transactions:');
    for (const tx of result.proposedTransactions) {
      console.log(`  [${tx.id}] ${tx.title} (risk: ${tx.riskLevel})`);
      console.log(`    ${tx.rationale}`);
      for (const ix of tx.instructionsSummary) {
        console.log(`    - ${ix}`);
      }
      if (tx.estimatedRentRecoveredLamports) {
        console.log(`    Estimated rent recovered: ${tx.estimatedRentRecoveredLamports} lamports`);
      }
      if (tx.serializedTransaction) {
        console.log(`    Serialized tx: ${tx.serializedTransaction.slice(0, 40)}...`);
      }
      console.log('');
    }
  }
}

main().catch((err) => {
  console.error('Error:', err.message ?? err);
  process.exit(1);
});
