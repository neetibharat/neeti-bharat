import { CheckoutDismissedError, type PaymentAdapter } from './checkout';

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayOptions {
  key: string;
  subscription_id: string;
  prefill: { name: string; email: string };
  handler: () => void;
  modal: { ondismiss: () => void };
}

interface RazorpayWindow {
  Razorpay?: new (options: RazorpayOptions) => { open(): void };
}

function loadScript(): Promise<void> {
  if ((window as RazorpayWindow).Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load the payment window.'));
    document.head.append(script);
  });
}

/** The only place that knows Razorpay's checkout. The webhook, not this callback, is what grants access. */
export const razorpayAdapter: PaymentAdapter = {
  async open(config, prefill) {
    await loadScript();
    const Razorpay = (window as RazorpayWindow).Razorpay;
    if (!Razorpay) throw new Error('The payment window did not load.');
    await new Promise<void>((resolve, reject) => {
      new Razorpay({
        key: String(config.key),
        subscription_id: String(config.subscription_id),
        prefill,
        handler: () => resolve(),
        modal: { ondismiss: () => reject(new CheckoutDismissedError()) },
      }).open();
    });
  },
};
