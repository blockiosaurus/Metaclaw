import { describe, it, expect } from 'vitest';
import { classifyAssets } from '../classifyAssets.js';
import { resolveConfig } from '../config.js';
import type { WalletSnapshot, TokenAccountInfo, DigitalAssetInfo } from '../types.js';

const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const owner = 'OwnerPk11111111111111111111111111111111111';

function makeSnapshot(overrides: Partial<WalletSnapshot> = {}): WalletSnapshot {
  return {
    owner,
    tokenAccounts: [],
    digitalAssets: [],
    solBalance: 1000000000n,
    ...overrides,
  };
}

describe('classifyAssets', () => {
  it('returns empty for clean wallet', () => {
    const config = resolveConfig({ wallet: owner });
    const snapshot = makeSnapshot();
    const findings = classifyAssets(snapshot, config);
    expect(findings.length).toBe(0);
  });

  it('respects config toggles — disabling all detectors yields no findings', () => {
    const config = resolveConfig({
      wallet: owner,
      includeSpamNfts: false,
      includeSpamTokens: false,
      includeEmptyTokenAccounts: false,
      includeDelegateRevocations: false,
      includeWsolCleanup: false,
    });

    const snapshot = makeSnapshot({
      tokenAccounts: [
        {
          address: 'a1',
          mint: WSOL_MINT,
          owner,
          amount: 100n,
          isNative: true,
        },
        {
          address: 'a2',
          mint: 'SomeMint',
          owner,
          amount: 0n,
        },
      ],
      digitalAssets: [
        {
          address: 'n1',
          mint: 'n1',
          name: 'Free Claim at scam.xyz',
          symbol: '',
          uri: '',
          isFungible: false,
          frozen: false,
        },
      ],
    });

    const findings = classifyAssets(snapshot, config);
    expect(findings.length).toBe(0);
  });

  it('detects multiple categories in one scan', () => {
    const config = resolveConfig({ wallet: owner });
    const snapshot = makeSnapshot({
      tokenAccounts: [
        {
          address: 'empty1',
          mint: 'Mint1',
          owner,
          amount: 0n,
        },
        {
          address: 'wsol1',
          mint: WSOL_MINT,
          owner,
          amount: 5000000n,
          isNative: true,
        },
        {
          address: 'delegated1',
          mint: 'Mint2',
          owner,
          amount: 1000n,
          delegate: 'SomeDelegate',
          delegatedAmount: 500n,
        },
      ],
    });

    const findings = classifyAssets(snapshot, config);
    const categories = new Set(findings.map((f) => f.category));

    expect(categories.has('empty_token_account')).toBe(true);
    expect(categories.has('wsol')).toBe(true);
    expect(categories.has('delegate')).toBe(true);
  });

  it('individual toggles work correctly', () => {
    const config = resolveConfig({
      wallet: owner,
      includeEmptyTokenAccounts: true,
      includeWsolCleanup: false,
    });

    const snapshot = makeSnapshot({
      tokenAccounts: [
        { address: 'empty1', mint: 'Mint1', owner, amount: 0n },
        { address: 'wsol1', mint: WSOL_MINT, owner, amount: 100n, isNative: true },
      ],
    });

    const findings = classifyAssets(snapshot, config);
    expect(findings.some((f) => f.category === 'empty_token_account')).toBe(true);
    expect(findings.some((f) => f.category === 'wsol')).toBe(false);
  });
});
