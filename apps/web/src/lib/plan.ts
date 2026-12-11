import type { BillingSummary, PlanFeature } from '@neeti-bharat/shared';

/** Whether the organisation's plan unlocks a feature. Where billing is off, or not known, everything is open. */
export function hasFeature(billing: BillingSummary | null, feature: PlanFeature): boolean {
  if (!billing?.enabled) return true;
  return billing.plan?.features.includes(feature) ?? false;
}

/** Whether the subscription already pays for as many organisations as its plan allows. */
export function organizationsFull(billing: BillingSummary | null): boolean {
  if (!billing?.enabled) return false;
  const limit = billing.plan?.organizationLimit;
  return limit !== null && limit !== undefined && billing.organizationsUsed >= limit;
}

/** Whether every member place of the plan is taken, counting open invitations. */
export function seatsFull(billing: BillingSummary | null): boolean {
  if (!billing?.enabled) return false;
  const limit = billing.plan?.seatLimit;
  return limit !== null && limit !== undefined && billing.seatsUsed >= limit;
}

const MB = 1024 * 1024;
const GB = 1024;

/** A storage limit in megabytes as the plan states it: whole gigabytes where it divides evenly. */
export function storageLimitLabel(limitMb: number): { unit: 'gb' | 'mb'; value: number } {
  return limitMb % GB === 0 ? { unit: 'gb', value: limitMb / GB } : { unit: 'mb', value: limitMb };
}

/** Bytes as megabytes, to one decimal. */
export const bytesToMb = (bytes: number): number => Math.round((bytes / MB) * 10) / 10;
