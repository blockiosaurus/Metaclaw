import { describe, it, expect } from 'vitest';
import { detectSpamNfts } from '../heuristics/spamNft.js';
import { detectSpamTokens } from '../heuristics/spamToken.js';
import { detectEmptyTokenAccounts } from '../heuristics/emptyTokenAccount.js';
import { detectDelegates } from '../heuristics/delegates.js';
import { detectWsol } from '../heuristics/wsol.js';
import type { DigitalAssetInfo, TokenAccountInfo } from '../types.js';

// --- Fixtures ---

function makeNft(overrides: Partial<DigitalAssetInfo> = {}): DigitalAssetInfo {
  return {
    address: 'NFTaddr111111111111111111111111111111111111',
    mint: 'NFTmint111111111111111111111111111111111111',
    name: 'Cool Art #42',
    symbol: 'ART',
    uri: 'https://arweave.net/abc123',
    isFungible: false,
    frozen: false,
    collection: { address: 'col1', verified: true },
    creators: [{ address: 'creator1', verified: true, share: 100 }],
    ...overrides,
  };
}

function makeTokenAccount(overrides: Partial<TokenAccountInfo> = {}): TokenAccountInfo {
  return {
    address: 'TokenAddr1111111111111111111111111111111111',
    mint: 'TokenMint1111111111111111111111111111111111',
    owner: 'OwnerPk11111111111111111111111111111111111',
    amount: 1000000n,
    ...overrides,
  };
}

// --- Spam NFT Tests ---

describe('detectSpamNfts', () => {
  it('flags NFTs with scammy names', () => {
    const spam = makeNft({
      name: 'Free Claim at scam.xyz',
      collection: undefined,
      creators: [{ address: 'x', verified: false, share: 100 }],
    });
    const findings = detectSpamNfts([spam]);
    expect(findings.length).toBeGreaterThanOrEqual(1);
    expect(findings[0].category).toBe('spam_nft');
  });

  it('flags NFTs with "visit website" names', () => {
    const spam = makeNft({
      name: 'Visit sol-rewards.xyz to claim',
      collection: undefined,
      creators: [],
    });
    const findings = detectSpamNfts([spam]);
    expect(findings.length).toBeGreaterThanOrEqual(1);
    expect(findings.some((f) => f.category === 'spam_nft')).toBe(true);
  });

  it('flags NFTs with "congratulations" names', () => {
    const spam = makeNft({
      name: 'Congratulations! You Won 500 SOL',
      collection: undefined,
      creators: undefined,
    });
    const findings = detectSpamNfts([spam]);
    expect(findings.length).toBeGreaterThanOrEqual(1);
  });

  it('does not flag legitimate NFTs', () => {
    const legit = makeNft({
      name: 'DeGods #1234',
      collection: { address: 'degods', verified: true },
      creators: [{ address: 'degods-creator', verified: true, share: 100 }],
    });
    const findings = detectSpamNfts([legit]);
    expect(findings.length).toBe(0);
  });

  it('skips fungible assets', () => {
    const fungible = makeNft({ isFungible: true, name: 'Free Claim NOW' });
    const findings = detectSpamNfts([fungible]);
    expect(findings.length).toBe(0);
  });

  it('marks low-confidence spam as review-only', () => {
    const suspicious = makeNft({
      collection: undefined,
      creators: [{ address: 'x', verified: false, share: 100 }],
      // Name is clean, but no verified collection or creators
    });
    const findings = detectSpamNfts([suspicious]);
    // Should either be empty or review-only
    for (const f of findings) {
      if (f.confidence < 0.8) {
        expect(f.recommendedAction).toBe('review');
      }
    }
  });
});

// --- Spam Token Tests ---

describe('detectSpamTokens', () => {
  it('flags dust-amount tokens with spam names', () => {
    const account = makeTokenAccount({ amount: 100n });
    const asset: DigitalAssetInfo = makeNft({
      mint: account.mint,
      isFungible: true,
      name: 'Visit free-sol.xyz to claim',
    });
    const findings = detectSpamTokens([account], [asset]);
    expect(findings.length).toBeGreaterThanOrEqual(1);
    expect(findings[0].category).toBe('spam_token');
  });

  it('does not flag tokens with significant balances and clean names', () => {
    const account = makeTokenAccount({ amount: 1000000000n });
    const asset = makeNft({
      mint: account.mint,
      isFungible: true,
      name: 'USD Coin',
      symbol: 'USDC',
      creators: [{ address: 'circle', verified: true, share: 100 }],
    });
    const findings = detectSpamTokens([account], [asset]);
    expect(findings.length).toBe(0);
  });

  it('skips zero-balance accounts (handled by empty detector)', () => {
    const account = makeTokenAccount({ amount: 0n });
    const findings = detectSpamTokens([account], []);
    expect(findings.length).toBe(0);
  });

  it('skips native (WSOL) accounts', () => {
    const account = makeTokenAccount({ amount: 100n, isNative: true });
    const findings = detectSpamTokens([account], []);
    expect(findings.length).toBe(0);
  });
});

// --- Empty Token Account Tests ---

describe('detectEmptyTokenAccounts', () => {
  const owner = 'OwnerPk11111111111111111111111111111111111';

  it('detects empty token accounts', () => {
    const account = makeTokenAccount({ amount: 0n, owner });
    const findings = detectEmptyTokenAccounts([account], owner);
    expect(findings.length).toBe(1);
    expect(findings[0].category).toBe('empty_token_account');
    expect(findings[0].recommendedAction).toBe('close');
    expect(findings[0].confidence).toBeGreaterThan(0.9);
  });

  it('skips non-empty accounts', () => {
    const account = makeTokenAccount({ amount: 100n, owner });
    const findings = detectEmptyTokenAccounts([account], owner);
    expect(findings.length).toBe(0);
  });

  it('skips accounts not owned by the wallet', () => {
    const account = makeTokenAccount({ amount: 0n, owner: 'OtherOwner' });
    const findings = detectEmptyTokenAccounts([account], owner);
    expect(findings.length).toBe(0);
  });

  it('flags empty accounts with active delegates as review', () => {
    const account = makeTokenAccount({
      amount: 0n,
      owner,
      delegate: 'SomeDelegate',
      delegatedAmount: 1000n,
    });
    const findings = detectEmptyTokenAccounts([account], owner);
    expect(findings.length).toBe(1);
    expect(findings[0].recommendedAction).toBe('review');
  });
});

// --- Delegate Tests ---

describe('detectDelegates', () => {
  it('detects SPL token delegates', () => {
    const account = makeTokenAccount({
      delegate: 'DelegateAddr',
      delegatedAmount: 5000n,
    });
    const findings = detectDelegates([account], []);
    expect(findings.length).toBe(1);
    expect(findings[0].category).toBe('delegate');
    expect(findings[0].recommendedAction).toBe('revoke');
  });

  it('skips accounts without delegates', () => {
    const account = makeTokenAccount({});
    const findings = detectDelegates([account], []);
    expect(findings.length).toBe(0);
  });

  it('detects NFT delegates', () => {
    const nft = makeNft({ delegate: 'NFTDelegateAddr' });
    const findings = detectDelegates([], [nft]);
    expect(findings.length).toBe(1);
    expect(findings[0].category).toBe('nft_delegate');
    expect(findings[0].recommendedAction).toBe('revoke');
    expect(findings[0].severity).toBe('high');
  });

  it('skips fungible assets for NFT delegate check', () => {
    const token = makeNft({ isFungible: true, delegate: 'SomeDelegate' });
    const findings = detectDelegates([], [token]);
    expect(findings.length).toBe(0);
  });
});

// --- WSOL Tests ---

describe('detectWsol', () => {
  const WSOL_MINT = 'So11111111111111111111111111111111111111112';

  it('detects wrapped SOL with balance', () => {
    const account = makeTokenAccount({
      mint: WSOL_MINT,
      amount: 1000000000n,
      isNative: true,
    });
    const findings = detectWsol([account]);
    expect(findings.length).toBe(1);
    expect(findings[0].category).toBe('wsol');
    expect(findings[0].recommendedAction).toBe('unwrap');
  });

  it('detects empty WSOL accounts', () => {
    const account = makeTokenAccount({
      mint: WSOL_MINT,
      amount: 0n,
    });
    const findings = detectWsol([account]);
    expect(findings.length).toBe(1);
    expect(findings[0].recommendedAction).toBe('close');
  });

  it('skips non-WSOL accounts', () => {
    const account = makeTokenAccount({ mint: 'SomeOtherMint', amount: 100n });
    const findings = detectWsol([account]);
    expect(findings.length).toBe(0);
  });
});
