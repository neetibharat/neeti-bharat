import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError } from 'better-auth/api';
import { magicLink } from 'better-auth/plugins';
import { PASSWORD_MIN_LENGTH } from '@neeti-bharat/shared';
import type { LeadTrackingService } from '../core/lead-tracking/lead-tracking.service';
import type { MailService } from '../core/mail/mail.service';
import type { PrismaService } from '../core/prisma/prisma.service';
import type { AccessPolicyService } from './services/access-policy.service';
import {
  MAGIC_LINK_MINUTES,
  PASSWORD_LINK_MINUTES,
  passwordEmail,
  signInEmail,
} from './utils/sign-in-email';

const logger = new Logger('SignIn');

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

export interface AuthSettings {
  /** The address people use in the browser: sign-in links are built from it, and the web app proxies /api to us. */
  baseURL: string;
  secret: string;
  webOrigin: string;
  google?: OAuthClient;
  microsoft?: OAuthClient & { tenantId: string };
}

export interface AuthDeps {
  settings: AuthSettings;
  prisma: PrismaService;
  mail: MailService;
  access: AccessPolicyService;
  leads: LeadTrackingService;
}

const OPEN_TENANTS = ['common', 'organizations', 'consumers'];

/**
 * Google verifies emails. Microsoft does only inside one tenant: on an open tenant anyone can set any
 * email on their account, so linking by email there would let them take over someone else's.
 */
function linkableProviders({ microsoft }: AuthSettings): string[] {
  const microsoftIsOneTenant = microsoft && !OPEN_TENANTS.includes(microsoft.tenantId);
  return ['google', ...(microsoftIsOneTenant ? ['microsoft'] : [])];
}

/**
 * Only the first person and invited people may get a new account, whichever way they sign in (or anyone, with open
 * sign-up). Once an account exists it is reported to Geolytics, with the campaign the visitor arrived with when they
 * agreed to that cookie. The report is not awaited and cannot stop anyone signing in.
 */
function newUserHooks(access: AccessPolicyService, leads: LeadTrackingService) {
  return {
    before: async (user: { email: string }) => {
      const decision = await access.decide(user.email);
      if (!decision.allowed) {
        throw new APIError('FORBIDDEN', {
          message: 'INVITATION_REQUIRED',
          code: 'INVITATION_REQUIRED',
        });
      }
      return { data: user };
    },
    after: (user: { id: string }, context: { request?: Request; headers?: Headers } | null) => {
      const cookies = context?.request?.headers.get('cookie') ?? context?.headers?.get('cookie');
      void leads.recordSignup(user.id, cookies);
      return Promise.resolve();
    },
  };
}

/**
 * Takes up the invitations a person has each time a session of theirs starts, so an organisation that invited them
 * appears the next time they sign in. A failure here is logged and must not stop them signing in.
 */
function sessionHooks(access: AccessPolicyService) {
  return {
    after: async (session: { userId: string }) => {
      try {
        await access.joinInvitedFor(session.userId);
      } catch (error) {
        logger.error(`Could not take up invitations: ${String(error)}`);
      }
    },
  };
}

/**
 * A password is added to an account that already exists, never made at sign-up: the account comes from an
 * invitation, a sign-in link or Google or Microsoft, and the emailed link proves the person owns the address. So
 * nobody can claim an invited address with a password of their own.
 */
function passwordSettings(mail: MailService) {
  return {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    resetPasswordTokenExpiresIn: PASSWORD_LINK_MINUTES * 60,
    revokeSessionsOnPasswordReset: true,
    // Better Auth calls this only for an address that has an account. It is not awaited, so the answer takes the
    // same time whether the address has one or not.
    sendResetPassword: ({ user, url }: { user: { email: string }; url: string }) => {
      void mail
        .send(passwordEmail(user.email, url))
        .catch((error: unknown) => logger.error(`Password email failed: ${String(error)}`));
      return Promise.resolve();
    },
  };
}

/** The one Better Auth instance. Its Prisma adapter is the only database access outside a repository. */
export function createAuth({ settings, prisma, mail, access, leads }: AuthDeps) {
  return betterAuth({
    baseURL: settings.baseURL,
    secret: settings.secret,
    trustedOrigins: [settings.webOrigin],
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    socialProviders: {
      ...(settings.google && { google: settings.google }),
      ...(settings.microsoft && { microsoft: settings.microsoft }),
    },
    // Sign-in links are the way in for strangers when sign-up is open, so each address is asked for few. Better Auth
    // applies limits in production only, counted per client address.
    rateLimit: {
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/magic-link': { window: 60, max: 5 },
        '/sign-in/email': { window: 60, max: 10 },
        '/request-password-reset': { window: 60, max: 5 },
      },
    },
    emailAndPassword: passwordSettings(mail),
    // Same email, different method: one person, one account.
    account: { accountLinking: { enabled: true, trustedProviders: linkableProviders(settings) } },
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_MINUTES * 60,
        sendMagicLink: async ({ email, url }) => {
          // Not invited: send nothing, so the response never reveals who has access. The mail is not awaited, so an
          // invited address does not answer more slowly than one that is not.
          if ((await access.decide(email)).allowed) {
            void mail
              .send(signInEmail(email, url))
              .catch((error: unknown) => logger.error(`Sign-in email failed: ${String(error)}`));
          }
        },
      }),
    ],
    databaseHooks: {
      user: { create: newUserHooks(access, leads) },
      session: { create: sessionHooks(access) },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
