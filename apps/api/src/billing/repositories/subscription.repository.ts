import { Injectable } from '@nestjs/common';
import type { SubscriptionStatus } from '@neeti-bharat/shared';
import type { BillingPlan, Prisma, Subscription } from '../../generated/prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';

export type SubscriptionWithPlan = Subscription & { plan: BillingPlan };

/** A subscription and how many open organisations it already pays for. */
export type SubscriptionWithUse = SubscriptionWithPlan & { organizationCount: number };

export interface NewSubscription {
  planId: string;
  buyerEmail: string;
  buyerName: string;
  company?: string;
  gstin?: string;
  trialEndsAt: Date | null;
  /** The subscription this one takes over from, when an organisation buys again. */
  replacesId?: string;
}

export interface SubscriptionChange {
  status?: SubscriptionStatus;
  currentPeriodEnd?: Date;
  lastEventAt?: Date;
  cancelAtPeriodEnd?: boolean;
}

const OPEN_ORGANIZATIONS = { organizations: { where: { closedAt: null } } };

/** A buyer has no organisation yet and a webhook has no request, so none of these methods is scoped by the database layer. */
@Injectable()
export class SubscriptionRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: NewSubscription): Promise<Subscription> {
    return this.prisma.db.subscription.create({ data });
  }

  async attachProvider(
    id: string,
    provider: string,
    providerSubscriptionId: string,
  ): Promise<void> {
    await this.prisma.db.subscription.update({
      where: { id },
      data: { provider, providerSubscriptionId },
    });
  }

  async update(id: string, change: SubscriptionChange): Promise<void> {
    await this.prisma.db.subscription.update({ where: { id }, data: change });
  }

  findById(id: string): Promise<Subscription | null> {
    return this.prisma.db.subscription.findUnique({ where: { id } });
  }

  findByProviderId(providerSubscriptionId: string): Promise<SubscriptionWithPlan | null> {
    return this.prisma.db.subscription.findUnique({
      where: { providerSubscriptionId },
      include: { plan: true },
    });
  }

  /** The subscription that pays for an organisation, if it has one. */
  async forOrganization(organizationId: string): Promise<SubscriptionWithPlan | null> {
    const row = await this.prisma.db.organization.findUnique({
      where: { id: organizationId },
      select: { subscription: { include: { plan: true } } },
    });
    return row?.subscription ?? null;
  }

  /** A subscription and the ones it took over from, newest first, as far as the provider knows them. */
  async historyOf(
    subscriptionId: string,
  ): Promise<{ id: string; providerSubscriptionId: string }[]> {
    const history: { id: string; providerSubscriptionId: string }[] = [];
    const seen = new Set<string>();
    for (let next: string | null = subscriptionId; next && !seen.has(next);) {
      seen.add(next);
      const row: Subscription | null = await this.prisma.db.subscription.findUnique({
        where: { id: next },
      });
      if (row?.providerSubscriptionId) {
        history.push({ id: row.id, providerSubscriptionId: row.providerSubscriptionId });
      }
      next = row?.replacesId ?? null;
    }
    return history;
  }

  /** Puts an organisation on a subscription, replacing the one it had. */
  async attachToOrganization(organizationId: string, subscriptionId: string): Promise<void> {
    await this.prisma.db.organization.update({
      where: { id: organizationId },
      data: { subscriptionId },
    });
  }

  /** The open organisations a subscription pays for. */
  async organizationIds(subscriptionId: string): Promise<string[]> {
    const rows = await this.prisma.db.organization.findMany({
      where: { subscriptionId, closedAt: null },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  /** Every subscription this person bought that could still be paying, oldest first, with what each already covers. */
  findBoughtBy(email: string): Promise<SubscriptionWithUse[]> {
    return this.findPaying({ buyerEmail: email });
  }

  /** The ones they bought, plus the ones paying for an open organisation they are an admin of: where they may start another organisation. */
  findUsableBy(person: { id: string; email: string }): Promise<SubscriptionWithUse[]> {
    const adminsIt = {
      organizations: {
        some: {
          closedAt: null,
          memberships: { some: { userId: person.id, role: 'admin' as const, disabledAt: null } },
        },
      },
    };
    return this.findPaying({ OR: [{ buyerEmail: person.email }, adminsIt] });
  }

  private async findPaying(who: Prisma.SubscriptionWhereInput): Promise<SubscriptionWithUse[]> {
    const rows = await this.prisma.db.subscription.findMany({
      where: { ...who, status: { in: ['trialing', 'active', 'past_due', 'cancelled'] } },
      include: { plan: true, _count: { select: OPEN_ORGANIZATIONS } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(({ _count, ...row }) => ({ ...row, organizationCount: _count.organizations }));
  }

  /** How many checkouts this person started in the last while without finishing, to stop a loop of them. */
  countRecentUnpaid(email: string, since: Date): Promise<number> {
    return this.prisma.db.subscription.count({
      where: { buyerEmail: email, status: 'incomplete', createdAt: { gt: since } },
    });
  }
}
