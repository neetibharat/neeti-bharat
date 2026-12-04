import type { SessionUser } from './session-user';

type User = Pick<SessionUser, 'role'> | null;

/** Whether the person may change things. Nobody signed in, and auditors, may not. */
export const canEdit = (user: User): boolean => user !== null && user.role !== 'auditor';

export const isAdminUser = (user: User): boolean => user?.role === 'admin';

/** Whether the person may approve proof. Auditors may, though they may change nothing else. */
export const canApprove = (user: User): boolean =>
  user?.role === 'admin' || user?.role === 'auditor';

/** What the signed-in person may do. Nobody signed in may do nothing. */
export const permissionsOf = (
  user: User,
): { canEdit: boolean; isAdmin: boolean; canApprove: boolean } => ({
  canEdit: canEdit(user),
  isAdmin: isAdminUser(user),
  canApprove: canApprove(user),
});
