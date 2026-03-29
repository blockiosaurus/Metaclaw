/**
 * Delegate detection.
 * Identifies SPL token delegate approvals and NFT delegates that can be revoked.
 */
import type { CleanupFinding, TokenAccountInfo, DigitalAssetInfo } from '../types.js';

export function detectDelegates(
  tokenAccounts: TokenAccountInfo[],
  digitalAssets: DigitalAssetInfo[],
): CleanupFinding[] {
  const findings: CleanupFinding[] = [];

  // SPL token delegates
  for (const account of tokenAccounts) {
    if (!account.delegate) continue;

    findings.push({
      id: `delegate-${account.address}`,
      category: 'delegate',
      label: `Token delegate on ${account.mint}`,
      description: `Token account has an active delegate (${account.delegate}) approved for ${account.delegatedAmount?.toString() ?? '0'} tokens. Revoking removes the delegate's ability to transfer tokens from this account.`,
      account: account.address,
      mint: account.mint,
      severity: 'medium',
      recommendedAction: 'revoke',
      confidence: 0.9,
      metadata: {
        delegate: account.delegate,
        delegatedAmount: account.delegatedAmount?.toString(),
      },
    });
  }

  // NFT delegates (from DAS metadata)
  for (const asset of digitalAssets) {
    if (asset.isFungible) continue;
    if (!asset.delegate) continue;

    findings.push({
      id: `nft-delegate-${asset.mint}`,
      category: 'nft_delegate',
      label: `NFT delegate on ${asset.name || asset.mint}`,
      description: `NFT "${asset.name || 'Unnamed'}" has an active delegate (${asset.delegate}). This delegate may be able to transfer or burn the NFT.`,
      account: asset.address,
      mint: asset.mint,
      severity: 'high',
      recommendedAction: 'revoke',
      confidence: 0.85,
      metadata: {
        delegate: asset.delegate,
        nftName: asset.name,
      },
    });
  }

  return findings;
}
