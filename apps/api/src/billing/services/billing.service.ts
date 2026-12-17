import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type {
  BillingInvoicesResponse,
  BillingPaymentLinkResponse,
  BillingPlansResponse,
  BillingSummary,
  PlanFeature,
} from '@neeti-bharat/shared';
import { ActivityService, type ActivityActor } from '../../activity/services/activity.service';
import { AppException } from '../../core/common/app.exception';
import { currentOrganizationId, runInOrganization } from '../../core/org/org-context';
import { GatewayError, SubscriptionGateway } from '../gateways/subscription-gateway';
import { PlanRepository } from '../repositories/plan.repository';
import {
  SubscriptionRepository,
  type SubscriptionWithPlan,
  type SubscriptionWithUse,
} from '../repositories/subscription.repository';
import { UsageRepository } from '../repositories/usage.repository';
import { isEntitled } from '../utils/entitlement';
import { featuresOf, toPlanSummary } from '../utils/plan-mapper';
import { NO_PLAN, summaryOf } from '../utils/summary';

const hasRoom = (subscription: SubscriptionWithUse): boolean =>
  subscription.plan.organizationLimit === null ||
  subscription.organizationCount < subscription.plan.organizationLimit;

interface Person {
  id: string;
  email: string;
}

/** What the rest of the app asks about billing: who may get in, what an organisation may do, how many it may add. */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly gateway: SubscriptionGateway,
    private readonly plans: PlanRepository,
    private readonly subscriptions: SubscriptionRepository,
    private readonly usage: UsageRepository,
    private readonly activity: ActivityService,
  ) {}

  /** Billing is on when the payment provider is set up. An install without one is free to use. */
  get enabled(): boolean {
    return this.gateway.configured;
  }

  async listPlans(): Promise<BillingPlansResponse> {
    if (!this.enabled) return { enabled: false, plans: [], offer: null };
    const [plans, names] = await Promise.all([this.plans.listForSale(), this.plans.namesByKey()]);
    const offer = this.gateway.offer;
    return {
      enabled: true,
      plans: plans.map((plan) => toPlanSummary(plan, names)),
      offer: offer && { percent: offer.percent, endsAt: offer.endsAt?.toISOString() ?? null },
    };
  }

  /** Whether this person has paid for a plan that still works, which is what lets them sign in with no organisation yet. */
  async hasPaid(email: string): Promise<boolean> {
    return this.enabled && (await this.workingBoughtBy(email)).length > 0;
  }

  /** Whether this person may start another organisation: always, where billing is off, since the install's own cap decides there. */
  async canCreateOrganization(person: Person): Promise<boolean> {
    return !this.enabled || (await this.workingFor(person)).some(hasRoom);
  }

  /** Refuses a new organisation to someone with nothing paid to put it on, or whose plans are all full. */
  async assertMayCreateOrganization(person: Person): Promise<void> {
    if (!this.enabled) return;
    const working = await this.workingFor(person);
    if (working.length === 0) {
      throw new AppException('SUBSCRIPTION_REQUIRED', HttpStatus.PAYMENT_REQUIRED);
    }
    if (!working.some(hasRoom)) {
      throw new AppException('ORGANIZATION_LIMIT', HttpStatus.CONFLICT, {
        limit: working[0]!.plan.organizationLimit ?? 0,
      });
    }
  }

  /** Puts a new organisation on the person's first paid subscription that has room for it. */
  async claimFor(person: Person, organizationId: string): Promise<void> {
    if (!this.enabled) return;
    const subscription = (await this.workingFor(person)).find(hasRoom);
    if (!subscription) return;
    await this.subscriptions.attachToOrganization(organizationId, subscription.id);
    await this.recordStarted(organizationId, subscription);
  }

  /** Refuses a request for an organisation whose subscription has lapsed, or whose plan lacks a feature the route needs. */
  async assertWorking(organizationId: string, needs: PlanFeature[] = []): Promise<void> {
    if (!this.enabled) return;
    const subscription = await this.subscriptions.forOrganization(organizationId);
    if (!subscription || !isEntitled(subscription, new Date())) {
      throw new AppException('SUBSCRIPTION_REQUIRED', HttpStatus.PAYMENT_REQUIRED);
    }
    const unlocked = featuresOf(subscription.plan);
    if (needs.some((feature) => !unlocked.includes(feature))) {
      throw new AppException('PLAN_FEATURE', HttpStatus.FORBIDDEN);
    }
  }

  /** For a route that is only partly a feature, such as one export among several. */
  assertFeature(feature: PlanFeature): Promise<void> {
    return this.assertWorking(currentOrganizationId(), [feature]);
  }

  /** Refuses a file that would take the organisation past the proof storage its plan allows. */
  async assertStorageFree(incomingBytes: number): Promise<void> {
    if (!this.enabled) return;
    const organizationId = currentOrganizationId();
    const plan = await this.workingPlan(organizationId);
    if (!plan || plan.storageLimitMb === null) return;
    const limitBytes = plan.storageLimitMb * 1024 * 1024;
    const used = await this.usage.storageBytes(await this.sharingOrganizations(organizationId));
    if (used + incomingBytes > limitBytes) {
      throw new AppException('STORAGE_LIMIT', HttpStatus.CONFLICT, {
        limitMb: plan.storageLimitMb,
      });
    }
  }

  /** Refuses another invitation once the plan's members, counting open invitations, are all taken. */
  async assertSeatFree(): Promise<void> {
    if (!this.enabled) return;
    const organizationId = currentOrganizationId();
    const plan = await this.workingPlan(organizationId);
    if (!plan || plan.seatLimit === null) return;
    const sharing = await this.sharingOrganizations(organizationId);
    if ((await this.usage.countSeats(sharing, new Date())) >= plan.seatLimit) {
      throw new AppException('SEAT_LIMIT', HttpStatus.CONFLICT, { limit: plan.seatLimit });
    }
  }

  async summary(): Promise<BillingSummary> {
    const organizationId = currentOrganizationId();
    const now = new Date();
    const subscription = this.enabled
      ? await this.subscriptions.forOrganization(organizationId)
      : null;
    const sharing = await this.sharingOrganizations(organizationId, subscription?.id);
    const usage = {
      seats: await this.usage.countSeats(sharing, now),
      storageBytes: await this.usage.storageBytes(sharing),
      organizations: subscription ? sharing.length : 0,
    };
    const base = {
      ...NO_PLAN,
      seatsUsed: usage.seats,
      storageUsedBytes: usage.storageBytes,
      organizationsUsed: usage.organizations,
    };
    if (!this.enabled) return { ...base, enabled: false, state: 'none' };
    if (!subscription) return { ...base, enabled: true, state: 'locked' };
    return summaryOf(subscription, usage, now, await this.plans.namesByKey());
  }

  /** Stops the next charge. The organisation keeps working until the period it has paid for ends. */
  async cancel(actor: ActivityActor): Promise<void> {
    const current = await this.subscriptions.forOrganization(currentOrganizationId());
    if (!current?.providerSubscriptionId || !isEntitled(current, new Date())) {
      throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    if (current.cancelAtPeriodEnd) return;
    const providerId = current.providerSubscriptionId;
    await this.viaGateway(() => this.gateway.cancelAtPeriodEnd(providerId));
    await this.subscriptions.update(current.id, { cancelAtPeriodEnd: true });
    await this.activity.record({
      actor,
      action: 'SUBSCRIPTION_CANCELLED',
      subject: { type: 'subscription', id: current.id },
      details: { plan: current.plan.name },
    });
  }

  /** One page of the charges on the organisation's subscription and the ones it took over from, newest first. */
  async invoices(page: number, limit: number): Promise<BillingInvoicesResponse> {
    const current = await this.subscriptions.forOrganization(currentOrganizationId());
    const history = current ? await this.subscriptions.historyOf(current.id) : [];
    if (!this.enabled || history.length === 0) {
      return { items: [], page, pageSize: limit, hasMore: false };
    }
    const start = (page - 1) * limit;
    // Each subscription is asked for enough to fill this page and to know whether another follows.
    const lists = await Promise.all(
      history.map((past) =>
        this.viaGateway(() =>
          this.gateway.listInvoices(past.providerSubscriptionId, {
            skip: 0,
            count: start + limit + 1,
          }),
        ),
      ),
    );
    const merged = lists.flat().sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime());
    const items = merged
      .slice(start, start + limit)
      .map((invoice) => ({ ...invoice, issuedAt: invoice.issuedAt.toISOString() }));
    return { items, page, pageSize: limit, hasMore: merged.length > start + limit };
  }

  /** The provider's page where the organisation's subscription can be paid or its card changed. */
  async paymentLink(): Promise<BillingPaymentLinkResponse> {
    const current = await this.subscriptions.forOrganization(currentOrganizationId());
    const providerId = current?.providerSubscriptionId;
    if (!this.enabled || !providerId) return { url: null };
    return { url: await this.viaGateway(() => this.gateway.paymentPage(providerId)) };
  }

  /** Records, in the organisation's log, that its subscription began. */
  recordStarted(organizationId: string, subscription: SubscriptionWithPlan): Promise<void> {
    return runInOrganization(organizationId, () =>
      this.activity.record({
        actor: { label: subscription.buyerName || subscription.buyerEmail },
        action: 'SUBSCRIPTION_STARTED',
        subject: { type: 'subscription', id: subscription.id },
        details: { plan: subscription.plan.name },
      }),
    );
  }

  /** The provider failing is not the caller's doing, so it becomes one error the web app can explain. */
  private async viaGateway<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof GatewayError)) throw error;
      this.logger.error(`The payment provider refused: ${error.message}`);
      throw new AppException('BILLING_UNAVAILABLE', HttpStatus.BAD_GATEWAY);
    }
  }

  /** What this person bought that still works, oldest first. */
  private async workingBoughtBy(email: string): Promise<SubscriptionWithUse[]> {
    const now = new Date();
    const bought = await this.subscriptions.findBoughtBy(email.toLowerCase());
    return bought.filter((subscription) => isEntitled(subscription, now));
  }

  /** What a person may start an organisation on: what they bought, and what pays for an organisation they administer. */
  private async workingFor(person: Person): Promise<SubscriptionWithUse[]> {
    const now = new Date();
    const usable = await this.subscriptions.findUsableBy({
      id: person.id,
      email: person.email.toLowerCase(),
    });
    return usable.filter((subscription) => isEntitled(subscription, now));
  }

  /** The organisations a plan's members and storage are shared across: all the ones its subscription pays for. */
  private async sharingOrganizations(
    organizationId: string,
    subscriptionId?: string,
  ): Promise<string[]> {
    const id = subscriptionId ?? (await this.subscriptions.forOrganization(organizationId))?.id;
    return id ? await this.subscriptions.organizationIds(id) : [organizationId];
  }

  private async workingPlan(organizationId: string) {
    const subscription = await this.subscriptions.forOrganization(organizationId);
    return subscription && isEntitled(subscription, new Date()) ? subscription.plan : null;
  }
}
