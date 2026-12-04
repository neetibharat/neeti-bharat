import type { AppRole, NotificationKind, NotificationState } from '@neeti-bharat/shared';
import { renderHtml, renderText, type EmailContent } from './email-layout';

export type MailLocale = 'en';

interface TemplateParams {
  signIn: { url: string; minutes: number };
  passwordLink: { url: string; minutes: number };
  invitation: {
    url: string;
    days: number;
    /** The organisation the person is invited to, and who invited them. */
    organization: string;
    inviter: string;
    role: AppRole;
  };
  notice: {
    url: string;
    organization: string;
    kind: NotificationKind;
    state: NotificationState;
    /** What it is about, such as the name of the person who made a request. */
    title: string;
    /** The due date as YYYY-MM-DD. */
    dueOn: string;
  };
}

type MailKey = keyof TemplateParams;
type Template<K extends MailKey> = (params: TemplateParams[K]) => {
  subject: string;
  content: EmailContent;
};

const ROLE_PHRASE: Record<AppRole, string> = {
  admin: 'as an admin',
  member: 'as a member',
  auditor: 'as an auditor, with read-only access',
};

const NOTICE_SUBJECT: Record<NotificationKind, (title: string) => string> = {
  breach: (title) => `The breach “${title}”`,
  request: (title) => `The request from ${title}`,
  proof: (title) => `The proof “${title}”`,
  review: (title) => `The review of the policy “${title}”`,
  vendor: (title) => `The review of the vendor “${title}”`,
  training: (title) => `The training “${title}”`,
};

/** Every word of every email lives here, keyed by locale. Only English is written so far. */
const TEMPLATES: Record<MailLocale, { [K in MailKey]: Template<K> }> = {
  en: {
    signIn: ({ url, minutes }) => ({
      subject: 'Your Neeti Bharat sign-in link',
      content: {
        preheader: `Your sign-in link works once and expires in ${minutes} minutes.`,
        heading: 'Sign in to Neeti Bharat',
        paragraphs: [
          `Use the button below to sign in. The link works once and expires in ${minutes} minutes.`,
        ],
        button: { label: 'Sign in', url },
        note: 'If you did not ask for this, you can ignore this email. Nobody can sign in without the link.',
        footer: 'Neeti Bharat. Sent because someone asked to sign in with this email address.',
      },
    }),
    passwordLink: ({ url, minutes }) => ({
      subject: 'Set or reset your Neeti Bharat password',
      content: {
        preheader: `Choose a password. The link works once and expires in ${minutes} minutes.`,
        heading: 'Set or reset your password',
        paragraphs: [
          `Use the button below to choose a password for signing in. The link works once and expires in ${minutes} minutes.`,
        ],
        button: { label: 'Choose a password', url },
        note: 'If you did not ask for this, you can ignore this email. Your password stays as it is until someone uses the link.',
        footer:
          'Neeti Bharat. Sent because someone asked to set a password for this email address.',
      },
    }),
    invitation: ({ url, days, organization, inviter, role }) => ({
      subject: `You are invited to ${organization} on Neeti Bharat`,
      content: {
        preheader: `${inviter} invited you to ${organization}.`,
        heading: `Join ${organization}`,
        paragraphs: [
          `${inviter} has invited you to ${organization} on Neeti Bharat, the toolkit for meeting the DPDP Act, ${ROLE_PHRASE[role]}.`,
          `Open Neeti Bharat and enter this email address to get your sign-in link. The invitation is valid for ${days} days.`,
        ],
        button: { label: 'Open Neeti Bharat', url },
        footer: 'Neeti Bharat. You are receiving this because someone added you to their team.',
      },
    }),
    notice: ({ url, organization, kind, state, title, dueOn }) => {
      const what = NOTICE_SUBJECT[kind](title);
      const late = state === 'overdue';
      return {
        subject: `${late ? 'Late' : 'Due soon'}: ${what} (${organization})`,
        content: {
          preheader: `${what} ${late ? 'was due on' : 'is due on'} ${dueOn}.`,
          heading: late ? 'Something is late' : 'Something is due soon',
          paragraphs: [
            `${what} in ${organization} ${late ? `was due on ${dueOn} and is late` : `is due on ${dueOn}`}.`,
            'It is on your list in Neeti Bharat.',
          ],
          button: { label: 'Open my work', url },
          footer:
            'Neeti Bharat. You choose which notices you get by email in your notification settings.',
        },
      };
    },
  },
};

/** The subject, plain text and HTML of one email, in the given language. */
export function renderMail<K extends MailKey>(
  locale: MailLocale,
  key: K,
  params: TemplateParams[K],
): { subject: string; text: string; html: string } {
  const { subject, content } = (TEMPLATES[locale][key] as Template<K>)(params);
  return { subject, text: renderText(content), html: renderHtml(content) };
}
