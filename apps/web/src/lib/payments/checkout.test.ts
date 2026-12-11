import { describe, expect, it, vi } from 'vitest';
import { openCheckout } from './checkout';

describe('openCheckout', () => {
  it('refuses a provider it has no checkout for', async () => {
    await expect(
      openCheckout(
        { subscriptionId: 's', provider: 'other', clientConfig: {} },
        { name: 'A', email: 'a@b.co' },
      ),
    ).rejects.toThrow('No checkout for provider other');
  });

  it('opens Razorpay with the keys the API sent and resolves when paid', async () => {
    const open = vi.fn();
    let options: { handler: () => void; key: string; subscription_id: string } | undefined;
    class FakeRazorpay {
      constructor(given: typeof options) {
        options = given;
      }
      open = open;
    }
    vi.stubGlobal('window', { Razorpay: FakeRazorpay });
    const pending = openCheckout(
      {
        subscriptionId: 's',
        provider: 'razorpay',
        clientConfig: { key: 'rzp_test_1', subscription_id: 'sub_1' },
      },
      { name: 'A', email: 'a@b.co' },
    );
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
    expect(options).toMatchObject({ key: 'rzp_test_1', subscription_id: 'sub_1' });
    options?.handler();
    await expect(pending).resolves.toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('rejects when the buyer closes the window', async () => {
    let dismiss: () => void = () => undefined;
    class FakeRazorpay {
      constructor(given: { modal: { ondismiss: () => void } }) {
        dismiss = given.modal.ondismiss;
      }
      open() {}
    }
    vi.stubGlobal('window', { Razorpay: FakeRazorpay });
    const pending = openCheckout(
      {
        subscriptionId: 's',
        provider: 'razorpay',
        clientConfig: { key: 'k', subscription_id: 's' },
      },
      { name: 'A', email: 'a@b.co' },
    );
    await Promise.resolve();
    await Promise.resolve();
    dismiss();
    await expect(pending).rejects.toThrow('Checkout closed');
    vi.unstubAllGlobals();
  });
});
