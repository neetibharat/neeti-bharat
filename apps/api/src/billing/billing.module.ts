import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { BillingController } from './controllers/billing.controller';
import { PublicBillingController } from './controllers/public-billing.controller';
import { RazorpayGateway } from './gateways/razorpay.gateway';
import { SubscriptionGateway } from './gateways/subscription-gateway';
import { BillingEventRepository } from './repositories/billing-event.repository';
import { PlanRepository } from './repositories/plan.repository';
import { SubscriptionRepository } from './repositories/subscription.repository';
import { UsageRepository } from './repositories/usage.repository';
import { BillingService } from './services/billing.service';
import { CheckoutService } from './services/checkout.service';
import { WebhookService } from './services/webhook.service';

@Module({
  imports: [ActivityModule],
  controllers: [BillingController, PublicBillingController],
  providers: [
    // The provider in use. Changing it means writing another SubscriptionGateway and naming it here.
    { provide: SubscriptionGateway, useClass: RazorpayGateway },
    BillingService,
    CheckoutService,
    WebhookService,
    PlanRepository,
    SubscriptionRepository,
    BillingEventRepository,
    UsageRepository,
  ],
  exports: [BillingService],
})
export class BillingModule {}
