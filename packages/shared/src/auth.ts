import type { OrganizationSummary } from './organizations.js';

/** The shortest password the API takes. The sign-in screens check it too, so a short one is not sent. */
export const PASSWORD_MIN_LENGTH = 12;

/**
 * Which sign-in methods besides the email link are switched on, and whether a stranger may make an account
 * (`OPEN_SIGNUP`), from `GET /v1/auth/providers`.
 */
export interface AuthProvidersResponse {
  google: boolean;
  microsoft: boolean;
  openSignup: boolean;
}

/** The signed-in person, as returned by `GET /v1/me`. */
export interface MeResponse {
  id: string;
  name: string;
  email: string;
  /** Every organisation they can open, each with their role there. Empty until they join or make one. */
  organizations: OrganizationSummary[];
  /** False when billing is on and nothing this person bought has room for another organisation. */
  canCreateOrganization: boolean;
}
