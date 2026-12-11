import { setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { LockedScreen } from '@/components/billing/locked-screen';
import { PastDueBanner } from '@/components/billing/past-due-banner';
import { UserProvider } from '@/components/providers/user-provider';
import { AppShell } from '@/components/shell/app-shell';
import { redirect } from '@/i18n/navigation';
import { requireLocale } from '@/i18n/require-locale';
import type { SessionUser } from '@/lib/session-user';
import { getBilling, getCurrentUser, getMe } from '@/lib/server-session';

interface AppLayoutProps {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}

/** Everything inside (app) needs a signed-in person in an organisation; anyone else goes to sign-in or to make one. */
export default async function AppLayout({ children, params }: AppLayoutProps) {
  const locale = requireLocale((await params).locale);
  setRequestLocale(locale);
  if (!(await getMe())) return redirect({ href: '/sign-in', locale });
  // Signed in but in no organisation yet: they make one, or wait for an invitation.
  const user = await getCurrentUser();
  if (!user) return redirect({ href: '/new-organization', locale });
  // A new organisation is set up first, by its admin.
  if (user.role === 'admin' && !user.organization.onboarded) {
    return redirect({ href: '/onboarding', locale });
  }

  return <AppFrame user={user}>{children}</AppFrame>;
}

/** The shell around a page, or the locked screen in its place when the organisation has no paid plan. */
async function AppFrame({ user, children }: { user: SessionUser; children: ReactNode }) {
  const billing = await getBilling(user.organization.id);
  const isAdmin = user.role === 'admin';
  if (billing?.enabled && billing.state === 'locked') {
    return <LockedScreen isAdmin={isAdmin} email={user.email} name={user.name} />;
  }

  return (
    <UserProvider user={user} billing={billing}>
      <AppShell user={user}>
        {billing?.state === 'past_due' && <PastDueBanner isAdmin={isAdmin} />}
        {children}
      </AppShell>
    </UserProvider>
  );
}
