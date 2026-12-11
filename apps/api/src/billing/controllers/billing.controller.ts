import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBody, ApiCookieAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type {
  BillingInvoicesResponse,
  BillingPaymentLinkResponse,
  BillingSummary,
  CheckoutResponse,
} from '@neeti-bharat/shared';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { actorOf } from '../../core/common/actor';
import { ZodValidationPipe } from '../../core/common/zod-validation.pipe';
import { currentOrganizationId } from '../../core/org/org-context';
import { AllowLocked, NoApiKey, Roles } from '../../core/org/roles.decorator';
import {
  SubscribeDto,
  listInvoicesSchema,
  subscribeSchema,
  type ListInvoicesQuery,
  type SubscribeInput,
} from '../dto/billing.dto';
import { BillingService } from '../services/billing.service';
import { CheckoutService } from '../services/checkout.service';

// Billing has to stay reachable when the subscription has lapsed, or nobody could pay to unlock the organisation.
@AllowLocked()
@ApiTags('Billing')
@ApiCookieAuth()
@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly checkout: CheckoutService,
  ) {}

  @Get()
  @Roles(['admin', 'member', 'auditor'])
  @ApiOperation({ summary: "The organisation's plan, its state and how many places are used" })
  summary(): Promise<BillingSummary> {
    return this.billing.summary();
  }

  @Get('invoices')
  @Roles(['admin'])
  @ApiOperation({
    summary: 'One page of the charges on the subscription, newest first (admin only)',
  })
  @ApiQuery({ name: 'page', required: false, description: 'From 1, default 1' })
  @ApiQuery({ name: 'limit', required: false, description: '1 to 50, default 12' })
  invoices(
    @Query(new ZodValidationPipe(listInvoicesSchema)) query: ListInvoicesQuery,
  ): Promise<BillingInvoicesResponse> {
    return this.billing.invoices(query.page, query.limit);
  }

  @Get('payment-link')
  @Roles(['admin'])
  @NoApiKey()
  @ApiOperation({
    summary: "The payment provider's page to pay a failed charge or change the card (admin only)",
  })
  paymentLink(): Promise<BillingPaymentLinkResponse> {
    return this.billing.paymentLink();
  }

  @Post('subscribe')
  @HttpCode(200)
  @Roles(['admin'])
  @NoApiKey()
  @ApiOperation({
    summary: 'Open a checkout for the organisation, for an admin to buy or renew a plan',
  })
  @ApiBody({ type: SubscribeDto })
  subscribe(
    @Body(new ZodValidationPipe(subscribeSchema)) body: SubscribeInput,
    @Session() { user }: UserSession,
  ): Promise<CheckoutResponse> {
    return this.checkout.open(
      body.planKey,
      { email: user.email, name: user.name || user.email },
      currentOrganizationId(),
    );
  }

  @Post('cancel')
  @HttpCode(204)
  @Roles(['admin'])
  @NoApiKey()
  @ApiOperation({ summary: 'Stop the next charge. The plan works until the paid period ends' })
  cancel(@Session() { user }: UserSession): Promise<void> {
    return this.billing.cancel(actorOf(user));
  }
}
