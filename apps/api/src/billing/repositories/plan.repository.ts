import { Injectable } from '@nestjs/common';
import type { BillingPlan } from '../../generated/prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';

/** Plans belong to no organisation: they are what the install sells. */
@Injectable()
export class PlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  listForSale(): Promise<BillingPlan[]> {
    return this.prisma.db.billingPlan.findMany({
      where: { active: true, listed: true },
      orderBy: [{ sortOrder: 'asc' }, { amountMinor: 'asc' }],
    });
  }

  /** Every plan's name by its key. */
  async namesByKey(): Promise<Record<string, string>> {
    const rows = await this.prisma.db.billingPlan.findMany({ select: { key: true, name: true } });
    return Object.fromEntries(rows.map((row) => [row.key, row.name]));
  }

  findForSale(key: string): Promise<BillingPlan | null> {
    return this.prisma.db.billingPlan.findFirst({ where: { key, active: true, listed: true } });
  }

  async setProviderPlan(
    id: string,
    providerPlanId: string,
    providerPlanFor: string,
  ): Promise<void> {
    await this.prisma.db.billingPlan.update({
      where: { id },
      data: { providerPlanId, providerPlanFor },
    });
  }
}
