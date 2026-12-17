/**
 * The one door to a payment provider's subscriptions. Everything in the API talks to this class and never to a
 * provider's own names or fields, so changing provider means writing one adapter (see razorpay.gateway.ts) and adding
 * it to the choice in billing.module.ts. Nothing else changes.
 */

export interface GatewayPlanInput {
  name: string;
  /** The smallest unit of the currency: paise for INR. */
  amountMinor: number;
  currency: string;
  interval: 'monthly' | 'yearly';
}

export interface GatewaySubscriptionInput {
  providerPlanId: string;
  interval: 'monthly' | 'yearly';
  /** Our own id for this subscription, so the provider's records can be matched back to ours. */
  reference: string;
  /** When the first charge is made. Null means now; a later time is how a free trial works. */
  firstChargeAt: Date | null;
  customer: { name: string; email: string };
}

/** A discount the provider applies to the first payment of a new subscription. */
export interface GatewayOffer {
  percent: number;
  /** After this the offer is neither sent nor shown. Null means it has no end. */
  endsAt: Date | null;
}

export interface GatewaySubscription {
  providerSubscriptionId: string;
  /** What the browser needs to open this provider's checkout. Only the matching web adapter reads it. */
  clientConfig: Record<string, string | number>;
}

/** What the provider can tell us about a subscription, in neutral terms. */
export const GATEWAY_EVENT_TYPES = [
  'authenticated',
  'activated',
  'charged',
  'payment_failed',
  'halted',
  'cancelled',
  'completed',
] as const;
export type GatewayEventType = (typeof GATEWAY_EVENT_TYPES)[number];

export interface GatewayEvent {
  /** Unique per event, so the same delivery sent twice is applied once. */
  id: string;
  type: GatewayEventType;
  providerSubscriptionId: string;
  occurredAt: Date;
  /** The end of what has been paid for, when the event says. */
  currentPeriodEnd: Date | null;
}

export interface GatewayInvoice {
  id: string;
  amountMinor: number;
  currency: string;
  status: 'paid' | 'open' | 'void';
  issuedAt: Date;
  url: string | null;
}

/** The provider's own API failed or refused. The message is for the logs, not for visitors. */
export class GatewayError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

/** A webhook arrived whose signature does not match: not from the provider, or tampered with. */
export class InvalidWebhookSignatureError extends Error {
  constructor() {
    super('Webhook signature does not match.');
    this.name = 'InvalidWebhookSignatureError';
  }
}

export abstract class SubscriptionGateway {
  /** The provider's name as stored on every subscription, such as "razorpay". */
  abstract readonly provider: string;

  /**
   * Which of the provider's separate worlds the keys belong to, such as "test" or "live". Plans and subscriptions made
   * in one do not exist in the other.
   */
  abstract readonly environment: string;

  /** False while the provider's keys are missing. Billing is off, and sign-in is free, until it is true. */
  abstract readonly configured: boolean;

  /** The discount a new subscription gets now, or null when there is none or it has ended. */
  abstract readonly offer: GatewayOffer | null;

  /** Makes the provider's plan for a price and returns its id. Providers do not let a plan's price be edited. */
  abstract createPlan(input: GatewayPlanInput): Promise<string>;

  abstract createSubscription(input: GatewaySubscriptionInput): Promise<GatewaySubscription>;

  /** Stops the next charge. What has been paid for stays usable until its period ends. */
  abstract cancelAtPeriodEnd(providerSubscriptionId: string): Promise<void>;

  /** The provider's own page for a subscription, where a failed charge can be paid or the card changed. Null when it has none. */
  abstract paymentPage(providerSubscriptionId: string): Promise<string | null>;

  /** The charges made on a subscription, newest first. `skip` and `count` page through them. */
  abstract listInvoices(
    providerSubscriptionId: string,
    page: { skip: number; count: number },
  ): Promise<GatewayInvoice[]>;

  /**
   * Verifies a webhook and turns it into a GatewayEvent. Null for events the API does not act on. Throws
   * InvalidWebhookSignatureError when the signature does not match.
   */
  abstract parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): GatewayEvent | null;
}
