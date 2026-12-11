import { describe, expect, it } from 'vitest';
import type { GatewayEvent } from '../gateways/subscription-gateway';
import { patchFor } from './event-patch';

const at = (day: number) => new Date(`2026-12-${String(day).padStart(2, '0')}T00:00:00Z`);
const event = (type: GatewayEvent['type'], day: number, end: Date | null = null): GatewayEvent => ({
  id: `e${day}${type}`,
  type,
  providerSubscriptionId: 'sub_1',
  occurredAt: at(day),
  currentPeriodEnd: end,
});
const row = (over = {}) => ({
  status: 'incomplete' as const,
  trialEndsAt: null,
  lastEventAt: null,
  ...over,
});

describe('patchFor', () => {
  it('turns a charge into an active subscription with its period end', () => {
    expect(patchFor(event('charged', 5, at(30)), row())).toEqual({
      status: 'active',
      currentPeriodEnd: at(30),
      lastEventAt: at(5),
    });
  });

  it('starts a trial when the mandate is set up and a first charge is still to come', () => {
    expect(patchFor(event('authenticated', 5), row({ trialEndsAt: at(19) }))?.status).toBe(
      'trialing',
    );
    expect(patchFor(event('authenticated', 5), row())?.status).toBeUndefined();
  });

  it.each([
    ['payment_failed', 'past_due'],
    ['halted', 'halted'],
    ['cancelled', 'cancelled'],
    ['completed', 'ended'],
  ] as const)('maps %s to %s', (type, status) => {
    expect(patchFor(event(type, 6), row({ status: 'active' }))?.status).toBe(status);
  });

  it('ignores an event older than the last one applied, and applies one sent in the same moment', () => {
    expect(patchFor(event('payment_failed', 4), row({ lastEventAt: at(5) }))).toBeNull();
    expect(patchFor(event('activated', 5), row({ lastEventAt: at(5) }))?.status).toBe('active');
  });
});
