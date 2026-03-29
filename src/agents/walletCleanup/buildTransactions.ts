/**
 * Transaction builder.
 * Groups findings into unsigned transactions for the user to sign.
 * Uses Umi for transaction construction.
 */
import {
  publicKey as umiPublicKey,
  transactionBuilder,
  type PublicKey,
  type Signer,
  type TransactionBuilder,
  type Umi,
} from '@metaplex-foundation/umi';
import {
  closeToken,
  revokeTokenDelegate,
  burnToken,
} from '@metaplex-foundation/mpl-toolbox';
import { base64 } from '@metaplex-foundation/umi/serializers';
import type { CleanupFinding, ProposedTransaction, RiskLevel } from './types.js';
import { TOKEN_ACCOUNT_RENT_LAMPORTS } from './config.js';

interface TransactionGroup {
  title: string;
  description: string;
  rationale: string;
  riskLevel: RiskLevel;
  findings: CleanupFinding[];
  builders: TransactionBuilder[];
  instructionsSummary: string[];
  estimatedRentRecoveredLamports: bigint;
}

/**
 * Create a placeholder signer for unsigned transaction building.
 * The actual signing happens on the frontend — this just satisfies
 * Umi's type system during instruction construction.
 */
function placeholderSigner(pk: PublicKey): Signer {
  return {
    publicKey: pk,
    signMessage: async (msg: Uint8Array) => msg,
    signTransaction: async (tx: any) => tx,
    signAllTransactions: async (txs: any) => txs,
  };
}

export async function buildTransactions(
  umi: Umi,
  findings: CleanupFinding[],
  owner: string,
  maxInstructionsPerTx: number,
  dryRunOnly: boolean,
): Promise<ProposedTransaction[]> {
  if (dryRunOnly || findings.length === 0) {
    return findings.map((f) => ({
      id: `dry-${f.id}`,
      title: `[DRY RUN] ${f.label}`,
      description: f.description,
      rationale: `Would ${f.recommendedAction} ${f.account}`,
      relatedFindingIds: [f.id],
      instructionsSummary: [`${f.recommendedAction}: ${f.account}`],
      riskLevel: riskLevelForCategory(f.category),
      requiresUserSignature: true as const,
    }));
  }

  const ownerPk = umiPublicKey(owner);
  const groups = groupFindings(findings);
  const transactions: ProposedTransaction[] = [];
  let txIndex = 0;

  for (const group of groups) {
    for (const finding of group.findings) {
      const builder = buildInstructionForFinding(umi, finding, ownerPk);
      if (builder) {
        group.builders.push(builder);
        group.instructionsSummary.push(
          `${finding.recommendedAction}: ${finding.label}`,
        );
        if (finding.recommendedAction === 'close' || finding.recommendedAction === 'unwrap') {
          group.estimatedRentRecoveredLamports += TOKEN_ACCOUNT_RENT_LAMPORTS;
          if (finding.metadata?.wrappedAmount) {
            group.estimatedRentRecoveredLamports += BigInt(
              finding.metadata.wrappedAmount as string,
            );
          }
        }
      }
    }

    const batches = batchBuilders(group.builders, group.findings, group.instructionsSummary, maxInstructionsPerTx);

    for (const batch of batches) {
      txIndex++;
      let serializedTransaction: string | undefined;

      try {
        let combined = transactionBuilder();
        for (const b of batch.builders) {
          combined = combined.add(b);
        }

        const tx = await combined.buildWithLatestBlockhash(umi);
        const serialized = umi.transactions.serialize(tx);
        serializedTransaction = base64.deserialize(serialized)[0] as unknown as string;
      } catch {
        // If serialization fails, still return the proposal without serialized tx
      }

      transactions.push({
        id: `tx-${txIndex}`,
        title: batches.length > 1
          ? `${group.title} (batch ${batches.indexOf(batch) + 1}/${batches.length})`
          : group.title,
        description: group.description,
        rationale: group.rationale,
        relatedFindingIds: batch.findingIds,
        serializedTransaction,
        instructionsSummary: batch.summaries,
        estimatedRentRecoveredLamports: group.estimatedRentRecoveredLamports.toString(),
        riskLevel: group.riskLevel,
        requiresUserSignature: true as const,
      });
    }
  }

  return transactions;
}

function buildInstructionForFinding(
  umi: Umi,
  finding: CleanupFinding,
  owner: PublicKey,
): TransactionBuilder | null {
  const account = umiPublicKey(finding.account);
  const ownerSigner = placeholderSigner(owner);

  switch (finding.recommendedAction) {
    case 'burn': {
      if (!finding.mint) return null;
      return burnToken(umi, {
        account,
        mint: umiPublicKey(finding.mint),
        authority: ownerSigner,
        amount: finding.category === 'spam_nft' ? 1 : BigInt(finding.metadata?.balance as string ?? '0'),
      });
    }

    case 'close': {
      return closeToken(umi, {
        account,
        destination: owner,
        owner: ownerSigner,
      });
    }

    case 'unwrap': {
      // Closing a WSOL account unwraps SOL back to the owner
      return closeToken(umi, {
        account,
        destination: owner,
        owner: ownerSigner,
      });
    }

    case 'revoke': {
      return revokeTokenDelegate(umi, {
        source: account,
        owner: ownerSigner,
      });
    }

    case 'review':
      return null;
  }
}

function groupFindings(findings: CleanupFinding[]): TransactionGroup[] {
  const groups: Map<string, TransactionGroup> = new Map();

  const groupConfigs: Record<string, Omit<TransactionGroup, 'findings' | 'builders' | 'instructionsSummary' | 'estimatedRentRecoveredLamports'>> = {
    spam_nft: {
      title: 'Burn spam NFTs',
      description: 'Burns detected spam NFTs to clean up wallet',
      rationale: 'These NFTs were identified as spam/scam based on metadata analysis',
      riskLevel: 'medium',
    },
    spam_token: {
      title: 'Burn spam tokens',
      description: 'Burns detected spam fungible tokens',
      rationale: 'These tokens were identified as unsolicited spam airdrops',
      riskLevel: 'medium',
    },
    empty_token_account: {
      title: 'Close empty token accounts',
      description: 'Closes token accounts with zero balance to reclaim rent',
      rationale: 'Empty token accounts hold rent-exempt SOL that can be reclaimed',
      riskLevel: 'low',
    },
    delegate: {
      title: 'Revoke token delegates',
      description: 'Revokes delegate approvals on token accounts',
      rationale: 'Delegates can transfer tokens without your explicit approval per-transaction',
      riskLevel: 'low',
    },
    nft_delegate: {
      title: 'Revoke NFT delegates',
      description: 'Revokes delegate approvals on NFTs',
      rationale: 'NFT delegates can transfer or burn your NFTs',
      riskLevel: 'medium',
    },
    wsol: {
      title: 'Unwrap WSOL',
      description: 'Closes wrapped SOL accounts to recover SOL',
      rationale: 'Wrapped SOL can be unwrapped back to native SOL',
      riskLevel: 'low',
    },
  };

  for (const finding of findings) {
    if (finding.recommendedAction === 'review') continue;

    const key = finding.category;
    if (!groups.has(key)) {
      const config = groupConfigs[key] ?? {
        title: `Cleanup: ${key}`,
        description: `Actions for ${key}`,
        rationale: 'Wallet cleanup',
        riskLevel: 'medium' as RiskLevel,
      };
      groups.set(key, {
        ...config,
        findings: [],
        builders: [],
        instructionsSummary: [],
        estimatedRentRecoveredLamports: 0n,
      });
    }
    groups.get(key)!.findings.push(finding);
  }

  // Sort: safe operations first, risky ones last
  const order = ['empty_token_account', 'wsol', 'delegate', 'nft_delegate', 'spam_token', 'spam_nft'];
  return Array.from(groups.entries())
    .sort(([a], [b]) => (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b)))
    .map(([, group]) => group);
}

interface Batch {
  builders: TransactionBuilder[];
  findingIds: string[];
  summaries: string[];
}

function batchBuilders(
  builders: TransactionBuilder[],
  findings: CleanupFinding[],
  summaries: string[],
  maxPerTx: number,
): Batch[] {
  const batches: Batch[] = [];

  for (let i = 0; i < builders.length; i += maxPerTx) {
    const batchEnd = Math.min(i + maxPerTx, builders.length);
    batches.push({
      builders: builders.slice(i, batchEnd),
      findingIds: findings.slice(i, batchEnd).map((f) => f.id),
      summaries: summaries.slice(i, batchEnd),
    });
  }

  if (batches.length === 0 && findings.length > 0) {
    batches.push({
      builders: [],
      findingIds: findings.map((f) => f.id),
      summaries,
    });
  }

  return batches;
}

function riskLevelForCategory(category: string): RiskLevel {
  if (category === 'spam_nft' || category === 'spam_token' || category === 'nft_delegate') {
    return 'medium';
  }
  return 'low';
}
