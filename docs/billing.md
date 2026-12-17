# Billing

An install charges for access when Razorpay is set up (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`, all three). Without them nothing is charged and sign-in works as before. `OPEN_SIGNUP` is ignored on a charging install: a new account needs a paid plan or an invitation.

## How access works

1. The website's pricing buttons link to `/subscribe?plan=<key>` on the app. The buyer gives a name and an email (company and GSTIN are optional) and pays in Razorpay's checkout.
2. `POST /v1/billing/checkout` saves an `incomplete` subscription for that email and opens the subscription with the provider. Nothing is granted yet.
3. The provider's webhook (`POST /v1/billing/webhook`) is the only thing that moves a subscription. A charge makes it `active`; the sign-in check (`AccessPolicyService`) then lets that email in.
4. When the buyer makes an organisation, it is put on the first subscription they bought that still works and has room (`Organization.subscriptionId`). One subscription pays for as many organisations as its plan's `organizationLimit` allows; a new one past that is refused with `ORGANIZATION_LIMIT`. On an install that charges, this limit replaces `MAX_ORGANIZATIONS_PER_USER`.
5. Every request for an organisation checks its subscription (`OrganizationGuard`). A lapsed one gets `402 SUBSCRIPTION_REQUIRED` on every route except the ones marked `@AllowLocked()`, so an admin can still pay. Nothing is deleted when an organisation locks.

| Subscription                     | Works?                            |
| -------------------------------- | --------------------------------- |
| `trialing`, `active`, `past_due` | yes                               |
| `cancelled`                      | until the period it paid for ends |
| `incomplete`, `halted`, `ended`  | no                                |

## Plans are data

Plans are rows in `billing_plans`: name, price (`amountMinor`, in paise, before GST), `interval`, `trialDays`, `seatLimit` (null is unlimited), `highlights`, `listed`, `active`, `sortOrder`. Change a row and the subscribe page and the checkout follow; no deploy.

- **Price change.** Razorpay plans cannot be edited. The row remembers which price its provider plan was made for, and the next checkout makes a new one when it no longer matches. People already subscribed keep what they signed up for.
- **Trial.** Set `trialDays` above 0 on a plan. The buyer authorises the payment up front and the first charge is made after that many days. It is 0 on every plan today.
- **Discount.** `RAZORPAY_OFFER_ID` is an "Offer on Subscriptions" made in Razorpay's Dashboard (Offers), in the same mode as the keys. It is linked to every new subscription. `RAZORPAY_OFFER_PERCENT` is what it takes off, and `RAZORPAY_OFFER_ENDS_AT` is when it ends (optional, an ISO date). The id and the percent are set together; both only describe the offer, and Razorpay applies it with its own start, expiry, usage cap and payment method. Until the end date the plan cards, and the button that goes to payment, show the price with the percent taken off and the full price struck through. After it the offer is neither sent nor shown, so leave the end date the same as in Razorpay. Empty means no discount.
- **Organisations.** `organizationLimit` is how many organisations one subscription pays for (null is unlimited). They share its state: if it lapses, all of them lock together.
- **Our own organisations** are on the `internal` plan: unlimited, not listed, never lapses.
- **Features.** `features` lists what a plan unlocks: `api_keys` (the API key routes, and any request made with a key), `breach_workflow` (the breach routes) and `audit_export` (the audit pack and the activity log CSV). A route a plan lacks answers `403 PLAN_FEATURE`. Add a feature by naming it in `PLAN_FEATURES` in `packages/shared` and marking its routes with `@RequiresFeature`; give it to plans by editing their rows. A name the app does not know is ignored.
- **Storage.** `storageLimitMb` caps the proof files an organisation keeps (null is unlimited). An upload past it answers `409 STORAGE_LIMIT`.
- **Seats.** The invite route refuses another invitation when members plus open invitations reach `seatLimit` (`SEAT_LIMIT`).

```sql
-- Example: Growth costs ₹6,499 from now on.
UPDATE billing_plans SET "amountMinor" = 649900 WHERE key = 'growth';
```

## Cancelling

An admin cancels from My subscription (`/subscription`). `POST /v1/billing/cancel` asks the provider to stop at the end of the current cycle and marks the subscription `cancelAtPeriodEnd`. Nothing changes for the organisation until then: it stays `active` with full access. When the provider ends the subscription (`subscription.cancelled`), the subscription is `cancelled` and still works until `currentPeriodEnd`; after that the organisation locks. Nothing is deleted. To come back, an admin picks a plan on the locked screen. Cancelling again while one is scheduled does nothing.

Cancelling during a free trial is not handled: Razorpay may refuse a cycle-end cancellation on a subscription that has not been charged yet, and the admin would see `BILLING_UNAVAILABLE`. Trials are off today.

Admins can read the charges on the subscription (`GET /v1/billing/invoices`, paged). They come from the provider, so a provider outage shows as `BILLING_UNAVAILABLE`.

## Going live

Razorpay's test and live modes are separate: keys, plans, subscriptions and webhooks made in one do not exist in the other.

1. Put the live `RAZORPAY_KEY_ID` (`rzp_live_…`), `RAZORPAY_KEY_SECRET` and a new `RAZORPAY_WEBHOOK_SECRET` in the deployment, and add the webhook in Razorpay's live dashboard.
2. Plans need nothing by hand. Each plan remembers which provider, mode and price its Razorpay plan was made for, so the first live checkout makes a new one.
3. Subscriptions bought in test mode do not exist in live mode and will never get a webhook. Before opening to customers, end the ones still marked as working so they do not keep access for free: look for `subscriptions` rows with a `providerSubscriptionId` made during testing, and set their `status` to `ended`, or point their organisations at nothing.
4. Razorpay must have Subscriptions enabled on the live account.

## Changing the payment provider

Only `billing/gateways/razorpay.gateway.ts` knows Razorpay. Everything else uses `SubscriptionGateway`, which speaks in neutral terms (create a plan, create a subscription, cancel, parse a webhook into an event). To change provider:

1. Write `billing/gateways/<name>.gateway.ts` extending `SubscriptionGateway`.
2. Name it in `billing.module.ts` and add its keys to `core/config/env.validation.ts` and `.env.example`.
3. Add a web adapter in `apps/web/src/lib/payments/<name>.ts` and list it in `lib/payments/checkout.ts`.

Subscriptions and plan prices store the provider's name, so old ones stay readable.

## Razorpay setup

1. Dashboard → Settings → API Keys. Use `rzp_test_` keys in test mode.
2. Webhooks → add `https://<api address>/v1/billing/webhook`, a secret of your choice (the same value in `RAZORPAY_WEBHOOK_SECRET`) and the events `subscription.authenticated`, `activated`, `charged`, `pending`, `halted`, `cancelled` and `completed`.
3. Keep each charge, with GST, under ₹15,000: above that, cards and UPI ask the customer to approve every renewal.
