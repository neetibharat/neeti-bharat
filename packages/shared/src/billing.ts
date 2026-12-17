/** Where a subscription stands, as the app tracks it. Only a verified payment-provider event moves it. */
export const SUBSCRIPTION_STATUSES = [
  'incomplete',
  'trialing',
  'active',
  'past_due',
  'halted',
  'cancelled',
  'ended',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const BILLING_INTERVALS = ['monthly', 'yearly'] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

/** What an organisation can do right now. `locked` means its data is kept but it cannot be worked in until it pays. */
export const BILLING_STATES = ['none', 'trialing', 'active', 'past_due', 'locked'] as const;
export type BillingState = (typeof BILLING_STATES)[number];

/** What a plan can unlock. A route that needs one is refused, with PLAN_FEATURE, to an organisation whose plan lacks it. */
export const PLAN_FEATURES = ['api_keys', 'breach_workflow', 'audit_export'] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];

export const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const BILLING_NAME_MAX_LENGTH = 120;

/** A plan as shown to a buyer. Prices are in the smallest unit of the currency (paise for INR), before GST. */
export interface BillingPlanSummary {
  key: string;
  name: string;
  amountMinor: number;
  /** GST added on top of the price at checkout, in percent. */
  taxPercent: number;
  currency: string;
  interval: BillingInterval;
  /** Free days before the first charge. 0 means no trial. */
  trialDays: number;
  /** Null means unlimited. */
  seatLimit: number | null;
  /** How many organisations one subscription on this plan pays for. Null means unlimited. */
  organizationLimit: number | null;
  /** The name of the plan this one builds on, for "everything in …". Null for the first plan. */
  includesPlanName: string | null;
  /** Megabytes of proof files. Null means unlimited. */
  storageLimitMb: number | null;
  features: PlanFeature[];
  highlights: string[];
}

/** A discount on the first payment of a new subscription, for every plan. */
export interface BillingOffer {
  percent: number;
  /** Null means the offer has no end. */
  endsAt: string | null;
}

/** `GET /v1/billing/plans`. `enabled` is false on an install that does not charge, such as a private one. */
export interface BillingPlansResponse {
  enabled: boolean;
  plans: BillingPlanSummary[];
  offer: BillingOffer | null;
}

/** `POST /v1/billing/checkout`: a buyer who has no account yet. */
export interface CheckoutRequest {
  planKey: string;
  email: string;
  name: string;
  company?: string;
  gstin?: string;
}

/** `POST /v1/billing/subscribe`: an admin buying a plan for the organisation they are in. */
export interface SubscribeRequest {
  planKey: string;
}

/** What the browser needs to open the provider's checkout. Only the matching web adapter reads `clientConfig`. */
export interface CheckoutResponse {
  subscriptionId: string;
  provider: string;
  clientConfig: Record<string, string | number>;
}

/** `GET /v1/billing/checkout/:id`: whether the payment has been confirmed and the buyer may sign in. */
export interface CheckoutStatusResponse {
  ready: boolean;
}

/** `GET /v1/billing`: the plan the organisation is on, for every role. */
export interface BillingSummary {
  enabled: boolean;
  state: BillingState;
  plan: BillingPlanSummary | null;
  /** The next charge, or the end of the paid period when it is cancelled. */
  periodEndsAt: string | null;
  trialEndsAt: string | null;
  cancelsAtPeriodEnd: boolean;
  /** Whether there is a charge to stop. False for a plan that is given, such as the internal one, or one already cancelled. */
  canCancel: boolean;
  seatsUsed: number;
  storageUsedBytes: number;
  /** Organisations covered by the same subscription as this one, this included. */
  organizationsUsed: number;
}

export const INVOICE_STATUSES = ['paid', 'open', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_PAGE_SIZE = 12;

/** A charge on the subscription, as the payment provider issued it. The url is the provider's own page for it. */
export interface BillingInvoice {
  id: string;
  amountMinor: number;
  currency: string;
  status: InvoiceStatus;
  issuedAt: string;
  url: string | null;
}

/** One page of invoices, newest first. The provider does not say how many there are in all. */
export interface BillingInvoicesResponse {
  items: BillingInvoice[];
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/** `GET /v1/billing/payment-link`: the payment provider's own page for the subscription, where a failed charge can be paid or the card changed. */
export interface BillingPaymentLinkResponse {
  url: string | null;
}
