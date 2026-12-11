import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';

/**
 * What a subscription's organisations are using together, to hold against what the plan allows. A plan's members and
 * storage are shared by every organisation it pays for, so each method takes all of their ids.
 */
@Injectable()
export class UsageRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** People who can open any of the organisations, counted once each, and invitations still open, counted once per address. */
  async countSeats(organizationIds: string[], now: Date): Promise<number> {
    const [members, invited] = await Promise.all([
      this.prisma.db.membership.findMany({
        where: { organizationId: { in: organizationIds }, disabledAt: null },
        distinct: ['userId'],
        select: { userId: true },
      }),
      this.prisma.db.invitation.findMany({
        where: {
          organizationId: { in: organizationIds },
          status: 'pending',
          expiresAt: { gt: now },
        },
        distinct: ['email'],
        select: { email: true },
      }),
    ]);
    return members.length + invited.length;
  }

  /** Bytes of proof files kept across the organisations. Proof is scoped to one organisation by the database layer, so this reads across them with SQL. */
  async storageBytes(organizationIds: string[]): Promise<number> {
    const rows = await this.prisma.db.$queryRaw<{ bytes: bigint | null }[]>`
      SELECT COALESCE(SUM("fileSize"), 0)::bigint AS bytes
      FROM "evidence"
      WHERE "organizationId" = ANY(${organizationIds}::text[])`;
    return Number(rows[0]?.bytes ?? 0);
  }
}
