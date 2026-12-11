import type { CheckoutResponse } from '@neeti-bharat/shared';
import { razorpayAdapter } from './razorpay';

/** What the browser tells a provider's checkout about the buyer, so they do not type it twice. */
export interface CheckoutPrefill {
  name: string;
  email: string;
}

/** One payment provider's checkout in the browser. Resolves once the buyer has paid; rejects if they close it. */
export interface PaymentAdapter {
  open(config: Record<string, string | number>, prefill: CheckoutPrefill): Promise<void>;
}

/** The buyer closed the checkout without paying. */
export class CheckoutDismissedError extends Error {
  constructor() {
    super('Checkout closed before payment.');
    this.name = 'CheckoutDismissedError';
  }
}

const ADAPTERS: Record<string, PaymentAdapter> = { razorpay: razorpayAdapter };

/** Opens the checkout of the provider the API named. */
export function openCheckout(checkout: CheckoutResponse, prefill: CheckoutPrefill): Promise<void> {
  const adapter = ADAPTERS[checkout.provider];
  if (!adapter) return Promise.reject(new Error(`No checkout for provider ${checkout.provider}`));
  return adapter.open(checkout.clientConfig, prefill);
}
