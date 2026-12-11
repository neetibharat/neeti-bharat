'use client';

import type { BillingSummary, PlanFeature } from '@neeti-bharat/shared';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { rememberOrganization, setActiveOrganizationId } from '@/lib/active-organization';
import type { SessionUser } from '@/lib/session-user';
import { permissionsOf } from '@/lib/permissions';
import { hasFeature, seatsFull } from '@/lib/plan';

const UserContext = createContext<SessionUser | null>(null);
const BillingContext = createContext<BillingSummary | null>(null);

/** Hands the signed-in person, read once by the layout, to every page below it. */
export function UserProvider({
  user,
  billing = null,
  children,
}: {
  user: SessionUser;
  /** The plan the organisation is on, read once by the layout. Null where billing is not known. */
  billing?: BillingSummary | null;
  children: ReactNode;
}) {
  // Set while rendering, not in an effect, so the first requests of the page already say which organisation.
  setActiveOrganizationId(user.organization.id);
  useEffect(() => rememberOrganization(user.organization.id), [user.organization.id]);

  return (
    <UserContext.Provider value={user}>
      <BillingContext.Provider value={billing}>{children}</BillingContext.Provider>
    </UserContext.Provider>
  );
}

/** The signed-in person, or null outside the app. */
export const useCurrentUser = (): SessionUser | null => useContext(UserContext);

/** What the signed-in person may do. Without a person, nothing. */
export function useCan(): { canEdit: boolean; isAdmin: boolean; canApprove: boolean } {
  return permissionsOf(useCurrentUser());
}

/** The plan the organisation is on, or null where billing is not known. */
export const useBilling = (): BillingSummary | null => useContext(BillingContext);

/** What the organisation's plan unlocks. Open to everything where billing is off. */
export const useHasFeature = (feature: PlanFeature): boolean => hasFeature(useBilling(), feature);

/** The same check as a function, for code that asks about several features. */
export function useFeatureCheck(): (feature: PlanFeature) => boolean {
  const billing = useBilling();
  return (feature) => hasFeature(billing, feature);
}

/** Whether every member place of the plan is taken. */
export const useSeatsFull = (): boolean => seatsFull(useBilling());
