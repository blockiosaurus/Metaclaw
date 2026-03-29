/**
 * Chain inspection layer.
 * Fetches token accounts, digital assets, and delegates for a wallet.
 * Isolates all RPC reads from decision logic.
 */
import { createUmi } from '@metaplex-foundation/umi-bundle-defaults';
import {
  publicKey as umiPublicKey,
  type Umi,
} from '@metaplex-foundation/umi';
import { dasApi } from '@metaplex-foundation/digital-asset-standard-api';
import { fetchAllTokenByOwner } from '@metaplex-foundation/mpl-toolbox';
import type {
  WalletSnapshot,
  TokenAccountInfo,
  DigitalAssetInfo,
} from './types.js';

export function createInspectionUmi(rpcUrl: string): Umi {
  return createUmi(rpcUrl).use(dasApi());
}

export async function inspectWallet(
  umi: Umi,
  owner: string,
): Promise<WalletSnapshot> {
  const ownerPk = umiPublicKey(owner);

  const [tokenAccounts, digitalAssets, solBalance] = await Promise.all([
    fetchTokenAccounts(umi, ownerPk),
    fetchDigitalAssets(umi, owner),
    fetchSolBalance(umi, ownerPk),
  ]);

  return { owner, tokenAccounts, digitalAssets, solBalance };
}

async function fetchTokenAccounts(
  umi: Umi,
  owner: ReturnType<typeof umiPublicKey>,
): Promise<TokenAccountInfo[]> {
  const accounts = await fetchAllTokenByOwner(umi, owner);

  return accounts.map((account) => {
    const info: TokenAccountInfo = {
      address: account.publicKey.toString(),
      mint: account.mint.toString(),
      owner: account.owner.toString(),
      amount: account.amount,
    };

    if (account.delegate.__option === 'Some') {
      info.delegate = account.delegate.value.toString();
      info.delegatedAmount = account.delegatedAmount;
    }

    if (account.isNative.__option === 'Some') {
      info.isNative = true;
    }

    if (account.closeAuthority.__option === 'Some') {
      info.closeAuthority = account.closeAuthority.value.toString();
    }

    return info;
  });
}

async function fetchDigitalAssets(
  umi: Umi,
  owner: string,
): Promise<DigitalAssetInfo[]> {
  try {
    // Use DAS API to get all assets for the owner
    const response = await (umi as any).rpc.getAssetsByOwner({
      ownerAddress: owner,
      page: 1,
      limit: 1000,
    });

    if (!response?.items) return [];

    return response.items.map((item: any) => {
      const asset: DigitalAssetInfo = {
        address: item.id,
        mint: item.id,
        name: item.content?.metadata?.name ?? '',
        symbol: item.content?.metadata?.symbol ?? '',
        uri: item.content?.json_uri ?? '',
        isFungible: item.interface === 'FungibleToken' || item.interface === 'FungibleAsset',
        frozen: item.ownership?.frozen ?? false,
      };

      if (item.grouping?.length) {
        const collection = item.grouping.find(
          (g: any) => g.group_key === 'collection',
        );
        if (collection) {
          asset.collection = {
            address: collection.group_value,
            verified: collection.verified ?? false,
          };
        }
      }

      if (item.creators?.length) {
        asset.creators = item.creators.map((c: any) => ({
          address: c.address,
          verified: c.verified,
          share: c.share,
        }));
      }

      if (item.ownership?.delegate) {
        asset.delegate = item.ownership.delegate;
      }

      return asset;
    });
  } catch {
    // DAS API may not be available on all RPC endpoints
    return [];
  }
}

async function fetchSolBalance(
  umi: Umi,
  owner: ReturnType<typeof umiPublicKey>,
): Promise<bigint> {
  try {
    const account = await umi.rpc.getAccount(owner);
    if (account.exists) {
      return BigInt(account.lamports.basisPoints.toString());
    }
    return 0n;
  } catch {
    return 0n;
  }
}

