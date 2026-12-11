import { SetMetadata } from '@nestjs/common';
import type { AppRole, PlanFeature } from '@neeti-bharat/shared';

export const ROLES_KEY = 'organization:roles';
export const NO_ORGANIZATION_KEY = 'organization:none';
export const NO_API_KEY_KEY = 'organization:no-api-key';
export const REQUIRES_FEATURE_KEY = 'organization:requires-feature';
export const ALLOW_LOCKED_KEY = 'organization:allow-locked';

/**
 * Who may call a route: people whose role in the organisation they are working in is one of these.
 * It replaces the library's decorator of the same name, which reads one role off the account.
 */
export const Roles = (roles: readonly AppRole[]) => SetMetadata(ROLES_KEY, roles);

/** For a route that is not about one organisation, such as listing the ones a person can open. */
export const NoOrganization = () => SetMetadata(NO_ORGANIZATION_KEY, true);

/** For routes a person must use themselves, such as making API keys: a request signed in with a key is refused. */
export const NoApiKey = () => SetMetadata(NO_API_KEY_KEY, true);

/** For routes that must work while an organisation's subscription has lapsed, such as the ones that pay for it. */
export const AllowLocked = () => SetMetadata(ALLOW_LOCKED_KEY, true);

/** For routes that only some plans include. An organisation on a plan without the feature is refused. */
export const RequiresFeature = (feature: PlanFeature) => SetMetadata(REQUIRES_FEATURE_KEY, feature);
