import { describe, expect, it } from 'vitest';
import { clampRate, snapshotFromRate } from './platform-payments.types';

describe('fee snapshot', () => {
  it('applies store override rate to amount', () => {
    const s = snapshotFromRate('store', 0.05, 100);
    expect(s.commission).toBe(5);
    expect(s.net).toBe(95);
    expect(s.feeBps).toBe(500);
    expect(s.ruleId).toBe('store.commissionOverride');
  });

  it('clamps invalid rates', () => {
    expect(clampRate(2)).toBe(1);
    expect(clampRate(-1)).toBe(0);
    expect(clampRate(Number.NaN)).toBe(0.1);
  });

  it('labels provider vs global rules', () => {
    expect(snapshotFromRate('provider', 0.02, 50, { providerId: 'platform_crypto' }).ruleId).toBe(
      'provider.platform_crypto',
    );
    expect(snapshotFromRate('global', 0.1, 10).ruleId).toBe('global.default');
  });
});
