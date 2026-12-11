import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

@Injectable()
export class BillingEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Notes an event as seen. False when it was seen before, which is how a repeated delivery is dropped. */
  async firstTime(
    providerEventId: string,
    type: string,
    providerSubscriptionId: string,
  ): Promise<boolean> {
    const result = await this.prisma.db.billingEvent.createMany({
      data: [{ providerEventId, type, providerSubscriptionId }],
      skipDuplicates: true,
    });
    return result.count > 0;
  }
}
