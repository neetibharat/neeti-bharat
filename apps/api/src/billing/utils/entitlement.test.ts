import { describe, expect, it } from 'vitest';
import { isEntitled, stateOf } from './entitlement';

const now = new Date('2026-12-11T00:00:00Z');
const later = new Date('2026-12-20T00:00:00Z');
const earlier = new Date('2026-12-01T00:00:00Z');

describe('isEntitled', () => {
  it.each(['trialing', 'active', 'past_due'] as const)('lets a %s subscription work', (status) => {
    expect(isEntitled({ status, currentPeriodEnd: null }, now)).toBe(true);
  });

  it.each(['incomplete', 'halted', 'ended'] as const)('does not let a %s one work', (status) => {
    expect(isEntitled({ status, currentPeriodEnd: later }, now)).toBe(false);
  });

  it('keeps a cancelled subscription working until the period it paid for ends', () => {
    expect(isEntitled({ status: 'cancelled', currentPeriodEnd: later }, now)).toBe(true);
    expect(isEntitled({ status: 'cancelled', currentPeriodEnd: earlier }, now)).toBe(false);
    expect(isEntitled({ status: 'cancelled', currentPeriodEnd: null }, now)).toBe(false);
  });
});

describe('stateOf', () => {
  it('is locked with nothing that works, and the status of one that does', () => {
    expect(stateOf(null, now)).toBe('locked');
    expect(stateOf({ status: 'halted', currentPeriodEnd: null }, now)).toBe('locked');
    expect(stateOf({ status: 'past_due', currentPeriodEnd: null }, now)).toBe('past_due');
    expect(stateOf({ status: 'active', currentPeriodEnd: null }, now)).toBe('active');
  });

  it('calls a cancelled one inside its paid period active', () => {
    expect(stateOf({ status: 'cancelled', currentPeriodEnd: later }, now)).toBe('active');
  });
});
