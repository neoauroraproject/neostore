import { describe, expect, it } from 'vitest';
import { PolicyAction } from '@prisma/client';

/** Pure matcher used by ProductPolicyService (kept testable without Nest DI). */
export function matchPolicyRule(
  rule: {
    matchType?: string | null;
    matchCategoryContains?: string | null;
    matchNameContains?: string | null;
    action: PolicyAction | 'allow' | 'review' | 'block';
    reason?: string | null;
    id?: string;
    name?: string;
  },
  input: { name: string; type?: string | null; categoryName?: string | null },
) {
  const name = (input.name || '').toLowerCase();
  const type = (input.type || '').toLowerCase();
  const category = (input.categoryName || '').toLowerCase();
  if (rule.matchType && rule.matchType.toLowerCase() !== type) return false;
  if (rule.matchCategoryContains && !category.includes(rule.matchCategoryContains.toLowerCase())) {
    return false;
  }
  if (rule.matchNameContains && !name.includes(rule.matchNameContains.toLowerCase())) {
    return false;
  }
  return true;
}

describe('product policy matcher', () => {
  it('blocks weapon keyword', () => {
    const rule = {
      matchNameContains: 'weapon',
      action: 'block' as const,
      reason: 'no',
    };
    expect(matchPolicyRule(rule, { name: 'Laser weapon pack' })).toBe(true);
    expect(matchPolicyRule(rule, { name: 'VPN access' })).toBe(false);
  });

  it('respects type filter', () => {
    const rule = { matchType: 'Digital', matchNameContains: 'x', action: 'review' as const };
    expect(matchPolicyRule(rule, { name: 'x', type: 'Digital' })).toBe(true);
    expect(matchPolicyRule(rule, { name: 'x', type: 'Service' })).toBe(false);
  });
});
