import { describe, it, expect } from 'vitest';
import { validateFindings } from '../safety.js';
import type { CleanupFinding } from '../types.js';

function makeFinding(overrides: Partial<CleanupFinding> = {}): CleanupFinding {
  return {
    id: 'test-finding-1',
    category: 'spam_nft',
    label: 'Test Finding',
    description: 'A test finding',
    account: 'Account111',
    severity: 'medium',
    recommendedAction: 'burn',
    confidence: 0.9,
    ...overrides,
  };
}

describe('validateFindings', () => {
  it('approves high-confidence destructive findings', () => {
    const finding = makeFinding({ confidence: 0.9, recommendedAction: 'burn' });
    const { approved, reviewOnly } = validateFindings([finding]);
    expect(approved.length).toBe(1);
    expect(reviewOnly.length).toBe(0);
  });

  it('downgrades low-confidence destructive findings to review', () => {
    const finding = makeFinding({ confidence: 0.5, recommendedAction: 'burn' });
    const { approved, reviewOnly, warnings } = validateFindings([finding]);
    expect(approved.length).toBe(0);
    expect(reviewOnly.length).toBe(1);
    expect(reviewOnly[0].recommendedAction).toBe('review');
    expect(warnings.length).toBeGreaterThan(0);
  });

  it('passes review-only findings through', () => {
    const finding = makeFinding({ recommendedAction: 'review', confidence: 0.3 });
    const { approved, reviewOnly } = validateFindings([finding]);
    expect(approved.length).toBe(0);
    expect(reviewOnly.length).toBe(1);
  });

  it('approves high-confidence close actions', () => {
    const finding = makeFinding({
      category: 'empty_token_account',
      recommendedAction: 'close',
      confidence: 0.95,
    });
    const { approved } = validateFindings([finding]);
    expect(approved.length).toBe(1);
  });

  it('downgrades low-confidence revoke to review', () => {
    const finding = makeFinding({
      category: 'delegate',
      recommendedAction: 'revoke',
      confidence: 0.3,
    });
    const { approved, reviewOnly } = validateFindings([finding]);
    expect(approved.length).toBe(0);
    expect(reviewOnly.length).toBe(1);
  });

  it('approves reasonable-confidence revoke', () => {
    const finding = makeFinding({
      category: 'delegate',
      recommendedAction: 'revoke',
      confidence: 0.9,
    });
    const { approved } = validateFindings([finding]);
    expect(approved.length).toBe(1);
  });

  it('adds burn warnings when spam NFTs are approved', () => {
    const finding = makeFinding({
      category: 'spam_nft',
      recommendedAction: 'burn',
      confidence: 0.9,
    });
    const { warnings } = validateFindings([finding]);
    expect(warnings.some((w) => w.includes('Burning NFTs'))).toBe(true);
  });

  it('adds burn warnings when spam tokens are approved', () => {
    const finding = makeFinding({
      category: 'spam_token',
      recommendedAction: 'burn',
      confidence: 0.9,
    });
    const { warnings } = validateFindings([finding]);
    expect(warnings.some((w) => w.includes('Burning tokens'))).toBe(true);
  });

  it('handles empty findings list', () => {
    const { approved, reviewOnly, warnings } = validateFindings([]);
    expect(approved.length).toBe(0);
    expect(reviewOnly.length).toBe(0);
    expect(warnings.length).toBe(0);
  });

  it('handles mixed confidence findings', () => {
    const findings = [
      makeFinding({ id: 'high', confidence: 0.95, recommendedAction: 'burn' }),
      makeFinding({ id: 'low', confidence: 0.5, recommendedAction: 'burn' }),
      makeFinding({ id: 'review', confidence: 0.3, recommendedAction: 'review' }),
    ];
    const { approved, reviewOnly } = validateFindings(findings);
    expect(approved.length).toBe(1);
    expect(approved[0].id).toBe('high');
    expect(reviewOnly.length).toBe(2);
  });
});
