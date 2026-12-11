import {
  INVOICE_PAGE_SIZE,
  type BillingInvoicesResponse,
  type BillingPaymentLinkResponse,
  type BillingPlansResponse,
  type BillingSummary,
  type CheckoutRequest,
  type CheckoutResponse,
  type CheckoutStatusResponse,
  type SubscribeRequest,
} from '@neeti-bharat/shared';
import { baseApi } from './base-api';
import { CHANGES } from './tags';

// Paying and cancelling are written to the activity log.
export const billingApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getBillingPlans: build.query<BillingPlansResponse, void>({
      query: () => ({ url: '/billing/plans' }),
    }),
    getBilling: build.query<BillingSummary, void>({
      query: () => ({ url: '/billing' }),
      providesTags: ['Billing'],
    }),
    // The charges on the subscription, from the payment provider. A new one after a cancel or a renewal is read again.
    getBillingInvoices: build.query<BillingInvoicesResponse, number>({
      query: (page) => ({ url: '/billing/invoices', params: { page, limit: INVOICE_PAGE_SIZE } }),
      providesTags: ['Billing'],
    }),
    // The provider's page for paying a failed charge. Read when asked, never kept, because the link is the provider's to change.
    getPaymentLink: build.query<BillingPaymentLinkResponse, void>({
      query: () => ({ url: '/billing/payment-link' }),
      keepUnusedDataFor: 0,
    }),
    // A buyer with no account yet. The payment itself is confirmed later by the provider, not by the browser.
    startCheckout: build.mutation<CheckoutResponse, CheckoutRequest>({
      query: (body) => ({ url: '/billing/checkout', method: 'POST', body }),
    }),
    subscribe: build.mutation<CheckoutResponse, SubscribeRequest>({
      query: (body) => ({ url: '/billing/subscribe', method: 'POST', body }),
    }),
    getCheckoutStatus: build.query<CheckoutStatusResponse, string>({
      query: (id) => ({ url: `/billing/checkout/${encodeURIComponent(id)}` }),
    }),
    cancelSubscription: build.mutation<void, void>({
      query: () => ({ url: '/billing/cancel', method: 'POST' }),
      invalidatesTags: [...CHANGES.billing],
    }),
  }),
});

export const {
  useCancelSubscriptionMutation,
  useGetBillingInvoicesQuery,
  useGetBillingPlansQuery,
  useGetBillingQuery,
  useLazyGetPaymentLinkQuery,
  useGetCheckoutStatusQuery,
  useStartCheckoutMutation,
  useSubscribeMutation,
} = billingApi;
