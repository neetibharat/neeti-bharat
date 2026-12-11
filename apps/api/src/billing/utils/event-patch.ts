import type { SubscriptionStatus } from '@neeti-bharat/shared';
import type { GatewayEvent, GatewayEventType } from '../gateways/subscription-gateway';

export interface SubscriptionRow {
  status: SubscriptionStatus;
  trialEndsAt: Date | null;
  lastEventAt: Date | null;
}

export interface SubscriptionPatch {
  status?: SubscriptionStatus;
  currentPeriodEnd?: Date;
  lastEventAt: Date;
}

const STATUS_AFTER: Partial<Record<GatewayEventType, SubscriptionStatus>> = {
  activated: 'active',
  charged: 'active',
  payment_failed: 'past_due',
  halted: 'halted',
  cancelled: 'cancelled',
  completed: 'ended',
};

/** What an event changes, or null when it is older than what the row already reflects. */
export function patchFor(event: GatewayEvent, row: SubscriptionRow): SubscriptionPatch | null {
  if (row.lastEventAt && event.occurredAt < row.lastEventAt) return null;
  // A trial has its mandate set up first and is charged later, so "authenticated" is when it starts.
  const trialStarts = event.type === 'authenticated' && row.trialEndsAt !== null;
  const status = trialStarts ? 'trialing' : STATUS_AFTER[event.type];
  return {
    ...(status && { status }),
    ...(event.currentPeriodEnd && { currentPeriodEnd: event.currentPeriodEnd }),
    lastEventAt: event.occurredAt,
  };
}
