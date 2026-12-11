import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { CheckoutResponse, CheckoutStatusResponse } from '@neeti-bharat/shared';
import { AppException } from '../../core/common/app.exception';
import type { BillingPlan } from '../../generated/prisma/client';
import { GatewayError, SubscriptionGateway } from '../gateways/subscription-gateway';
import { isEntitled } from '../utils/entitlement';
import { chargedAmountMinor } from '../utils/plan-mapper';
import { PlanRepository } from '../repositories/plan.repository';
import { SubscriptionRepository } from '../repositories/subscription.repository';

export interface Buyer {
  email: string;
  name: string;
  company?: string;
  gstin?: string;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
// Checkouts opened and abandoned by one email within an hour, before it is told to wait.
const UNFINISHED_CHECKOUTS_PER_HOUR = 5;

/** The company and GST number, when the buyer gave them. */
const invoiceDetails = ({ company, gstin }: Buyer) => ({
  ...(company && { company }),
  ...(gstin && { gstin }),
});

/** Opens a checkout with the payment provider. Nothing here grants access: only the provider's webhook does. */
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);

  constructor(
    private readonly gateway: SubscriptionGateway,
    private readonly plans: PlanRepository,
    private readonly subscriptions: SubscriptionRepository,
  ) {}

  /** `organizationId` is set when an existing organisation buys; otherwise the buyer has no account yet. */
  async open(planKey: string, buyer: Buyer, organizationId?: string): Promise<CheckoutResponse> {
    if (!this.gateway.configured)
      throw new AppException('BILLING_NOT_CONFIGURED', HttpStatus.NOT_FOUND);
    const plan = await this.plans.findForSale(planKey);
    if (!plan) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const email = buyer.email.toLowerCase();
    await this.assertNotLooping(email);
    if (!organizationId) await this.assertNoPlanYet(email);
    const firstChargeAt =
      plan.trialDays > 0 ? new Date(Date.now() + plan.trialDays * DAY_MS) : null;
    const previous = organizationId ? await this.takeOver(organizationId) : null;
    const row = await this.subscriptions.create({
      planId: plan.id,
      buyerEmail: email,
      buyerName: buyer.name,
      trialEndsAt: firstChargeAt,
      ...(previous && { replacesId: previous }),
      ...invoiceDetails(buyer),
    });
    // An organisation buying again is one that has lapsed: it moves to the new subscription, which unlocks it once paid.
    if (organizationId) await this.subscriptions.attachToOrganization(organizationId, row.id);
    return this.startWithProvider(row.id, plan, firstChargeAt, { name: buyer.name, email });
  }

  private async startWithProvider(
    id: string,
    plan: BillingPlan,
    firstChargeAt: Date | null,
    customer: { name: string; email: string },
  ): Promise<CheckoutResponse> {
    try {
      const created = await this.gateway.createSubscription({
        providerPlanId: await this.providerPlanFor(plan),
        interval: plan.interval,
        reference: id,
        firstChargeAt,
        customer,
      });
      await this.subscriptions.attachProvider(
        id,
        this.gateway.provider,
        created.providerSubscriptionId,
      );
      return {
        subscriptionId: id,
        provider: this.gateway.provider,
        clientConfig: created.clientConfig,
      };
    } catch (error) {
      if (!(error instanceof GatewayError)) throw error;
      this.logger.error(`Could not open a checkout: ${error.message}`);
      throw new AppException('BILLING_UNAVAILABLE', HttpStatus.BAD_GATEWAY);
    }
  }

  /** Someone whose plan still works has nothing to buy here: more organisations come with the plan, and the rest is managed after signing in. */
  private async assertNoPlanYet(email: string): Promise<void> {
    const now = new Date();
    const bought = await this.subscriptions.findBoughtBy(email);
    if (bought.some((subscription) => isEntitled(subscription, now))) {
      throw new AppException('ALREADY_SUBSCRIBED', HttpStatus.CONFLICT);
    }
  }

  /** An organisation with a plan that still works has nothing to buy. Otherwise, the subscription it is leaving. */
  private async takeOver(organizationId: string): Promise<string | null> {
    const current = await this.subscriptions.forOrganization(organizationId);
    if (current && isEntitled(current, new Date())) {
      throw new AppException('CONFLICT', HttpStatus.CONFLICT);
    }
    return current?.id ?? null;
  }

  /** Whether the payment has been confirmed, so a buyer waiting on the page knows when to sign in. */
  async status(id: string): Promise<CheckoutStatusResponse> {
    const row = await this.subscriptions.findById(id);
    return { ready: row !== null && (row.status === 'trialing' || row.status === 'active') };
  }

  private async assertNotLooping(email: string): Promise<void> {
    const since = new Date(Date.now() - HOUR_MS);
    if (
      (await this.subscriptions.countRecentUnpaid(email, since)) >= UNFINISHED_CHECKOUTS_PER_HOUR
    ) {
      throw new AppException('RATE_LIMITED', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /** The provider's id for the plan's current price. A provider cannot edit a plan, so a changed price gets a new one. */
  private async providerPlanFor(plan: BillingPlan): Promise<string> {
    const price = [
      this.gateway.provider,
      this.gateway.environment,
      chargedAmountMinor(plan),
      plan.currency,
      plan.interval,
    ].join(':');
    if (plan.providerPlanId && plan.providerPlanFor === price) return plan.providerPlanId;
    const providerPlanId = await this.gateway.createPlan({
      name: plan.name,
      amountMinor: chargedAmountMinor(plan),
      currency: plan.currency,
      interval: plan.interval,
    });
    await this.plans.setProviderPlan(plan.id, providerPlanId, price);
    return providerPlanId;
  }
}
