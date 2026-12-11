import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { AppException } from '../../core/common/app.exception';
import { runInOrganization } from '../../core/org/org-context';
import { ActivityService } from '../../activity/services/activity.service';
import {
  InvalidWebhookSignatureError,
  SubscriptionGateway,
  type GatewayEvent,
} from '../gateways/subscription-gateway';
import { BillingEventRepository } from '../repositories/billing-event.repository';
import {
  SubscriptionRepository,
  type SubscriptionWithPlan,
} from '../repositories/subscription.repository';
import { patchFor, type SubscriptionPatch } from '../utils/event-patch';
import { BillingService } from './billing.service';

const ENDING = new Set(['halted', 'cancelled', 'ended']);

/** Applies the payment provider's events. This is the only thing that changes what a subscription says. */
@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly gateway: SubscriptionGateway,
    private readonly events: BillingEventRepository,
    private readonly subscriptions: SubscriptionRepository,
    private readonly activity: ActivityService,
    private readonly billing: BillingService,
  ) {}

  async handle(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<void> {
    const event = this.verified(rawBody, headers);
    if (!event) return;
    const row = await this.subscriptions.findByProviderId(event.providerSubscriptionId);
    if (!row) {
      this.logger.warn(
        `An event for a subscription we do not know: ${event.providerSubscriptionId}`,
      );
      return;
    }
    if (!(await this.events.firstTime(event.id, event.type, event.providerSubscriptionId))) return;
    const patch = patchFor(event, row);
    if (!patch) return;
    await this.subscriptions.update(row.id, patch);
    await this.recordChange(row, patch, event);
  }

  private verified(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): GatewayEvent | null {
    try {
      return this.gateway.parseWebhook(rawBody, headers);
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
  }

  /** Writes what changed to the log of each organisation the subscription pays for. A buyer with none yet has no log. */
  private async recordChange(
    row: SubscriptionWithPlan,
    patch: SubscriptionPatch,
    event: GatewayEvent,
  ): Promise<void> {
    const what = this.whatHappened(row, patch);
    if (!what) return;
    for (const organizationId of await this.subscriptions.organizationIds(row.id)) {
      if (what === 'started') await this.billing.recordStarted(organizationId, row);
      else await this.recordIn(organizationId, row, what, event);
    }
  }

  /** What the log should say about a change, or nothing when it is not worth a line. */
  private whatHappened(row: SubscriptionWithPlan, patch: SubscriptionPatch) {
    if (!patch.status || patch.status === row.status) return null;
    const works = patch.status === 'trialing' || patch.status === 'active';
    if (row.status === 'incomplete' && works) return 'started' as const;
    return this.actionFor(patch.status);
  }

  private recordIn(
    organizationId: string,
    row: SubscriptionWithPlan,
    action: 'SUBSCRIPTION_PAYMENT_FAILED' | 'SUBSCRIPTION_ENDED',
    event: GatewayEvent,
  ): Promise<void> {
    return runInOrganization(organizationId, () =>
      this.activity.record({
        actor: { label: this.gateway.provider },
        action,
        subject: { type: 'subscription', id: row.id },
        details: { plan: row.plan.name, event: event.type },
      }),
    );
  }

  private actionFor(status: string) {
    if (status === 'past_due') return 'SUBSCRIPTION_PAYMENT_FAILED' as const;
    return ENDING.has(status) ? ('SUBSCRIPTION_ENDED' as const) : null;
  }
}
