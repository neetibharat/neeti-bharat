import { describe, expect, it } from 'vitest';
import { chargedAmountMinor } from './plan-mapper';

describe('chargedAmountMinor', () => {
  it('adds the plan GST to the price and rounds to the smallest unit', () => {
    expect(chargedAmountMinor({ amountMinor: 599900, taxPercent: 18 })).toBe(707882);
    expect(chargedAmountMinor({ amountMinor: 249900, taxPercent: 18 })).toBe(294882);
    expect(chargedAmountMinor({ amountMinor: 1199900, taxPercent: 18 })).toBe(1415882);
  });

  it('adds nothing where there is no tax or no price', () => {
    expect(chargedAmountMinor({ amountMinor: 599900, taxPercent: 0 })).toBe(599900);
    expect(chargedAmountMinor({ amountMinor: 0, taxPercent: 18 })).toBe(0);
  });

  it('rounds a half unit up', () => {
    expect(chargedAmountMinor({ amountMinor: 1, taxPercent: 50 })).toBe(2);
  });
});
