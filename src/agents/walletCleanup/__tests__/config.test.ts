import { describe, it, expect } from 'vitest';
import { resolveConfig, DEFAULT_MAX_INSTRUCTIONS_PER_TX, DEFAULT_RPC_URL } from '../config.js';

describe('resolveConfig', () => {
  it('fills defaults for minimal input', () => {
    const config = resolveConfig({ wallet: 'abc123' });
    expect(config.wallet).toBe('abc123');
    expect(config.rpcUrl).toBe(DEFAULT_RPC_URL);
    expect(config.includeSpamNfts).toBe(true);
    expect(config.includeSpamTokens).toBe(true);
    expect(config.includeEmptyTokenAccounts).toBe(true);
    expect(config.includeDelegateRevocations).toBe(true);
    expect(config.includeWsolCleanup).toBe(true);
    expect(config.dryRunOnly).toBe(false);
    expect(config.maxInstructionsPerTx).toBe(DEFAULT_MAX_INSTRUCTIONS_PER_TX);
  });

  it('respects overrides', () => {
    const config = resolveConfig({
      wallet: 'abc',
      rpcUrl: 'http://custom-rpc',
      includeSpamNfts: false,
      dryRunOnly: true,
      maxInstructionsPerTx: 5,
    });
    expect(config.rpcUrl).toBe('http://custom-rpc');
    expect(config.includeSpamNfts).toBe(false);
    expect(config.dryRunOnly).toBe(true);
    expect(config.maxInstructionsPerTx).toBe(5);
  });
});
