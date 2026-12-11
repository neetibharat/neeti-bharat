import type { BillingPlanSummary } from '@neeti-bharat/shared';
import { storageLimitLabel } from './plan';

/** The messages a limit can be said with, under billing.plan. */
export type LimitMessage =
  | 'seats'
  | 'unlimitedSeats'
  | 'organizations'
  | 'unlimitedOrganizations'
  | 'storage.gb'
  | 'storage.mb'
  | 'unlimitedStorage';

/** One line of a plan's limits, in the order the card shows them. */
export interface PlanLimitRow {
  id: 'seats' | 'organizations' | 'storage';
  text: string;
}

/**
 * The limits of a plan as rows. A limit that is null is unlimited, and says so rather than going missing.
 * `say` turns a message and a number into words, so the wording stays in the message file.
 */
export function planLimitRows(
  plan: BillingPlanSummary,
  say: (message: LimitMessage, count: number) => string,
): PlanLimitRow[] {
  const storage = plan.storageLimitMb === null ? null : storageLimitLabel(plan.storageLimitMb);
  return [
    {
      id: 'seats',
      text: say(plan.seatLimit === null ? 'unlimitedSeats' : 'seats', plan.seatLimit ?? 0),
    },
    {
      id: 'organizations',
      text: say(
        plan.organizationLimit === null ? 'unlimitedOrganizations' : 'organizations',
        plan.organizationLimit ?? 0,
      ),
    },
    {
      id: 'storage',
      text: storage ? say(`storage.${storage.unit}`, storage.value) : say('unlimitedStorage', 0),
    },
  ];
}
