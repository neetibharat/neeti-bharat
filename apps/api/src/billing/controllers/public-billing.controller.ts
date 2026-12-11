import { Body, Controller, Get, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  BillingPlansResponse,
  CheckoutResponse,
  CheckoutStatusResponse,
} from '@neeti-bharat/shared';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ZodValidationPipe } from '../../core/common/zod-validation.pipe';
import { NoOrganization } from '../../core/org/roles.decorator';
import { CheckoutDto, checkoutSchema, type CheckoutInput } from '../dto/billing.dto';
import { BillingService } from '../services/billing.service';
import { CheckoutService } from '../services/checkout.service';
import { WebhookService } from '../services/webhook.service';

interface WebhookRequest {
  rawBody?: Buffer;
  headers: Record<string, string | string[] | undefined>;
}

/** What a buyer and the payment provider reach with nobody signed in. */
@ApiTags('Billing')
@AllowAnonymous()
@NoOrganization()
@Controller('billing')
export class PublicBillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly checkout: CheckoutService,
    private readonly webhook: WebhookService,
  ) {}

  @Get('plans')
  @ApiOperation({ summary: 'The plans on sale, and whether this install charges at all' })
  plans(): Promise<BillingPlansResponse> {
    return this.billing.listPlans();
  }

  @Post('checkout')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Open a checkout for a buyer who has no account yet. Nothing is granted until it is paid',
  })
  @ApiBody({ type: CheckoutDto })
  open(
    @Body(new ZodValidationPipe(checkoutSchema)) body: CheckoutInput,
  ): Promise<CheckoutResponse> {
    const { planKey, ...buyer } = body;
    return this.checkout.open(planKey, buyer);
  }

  @Get('checkout/:id')
  @ApiOperation({ summary: 'Whether a checkout has been paid, so the buyer knows when to sign in' })
  status(@Param('id') id: string): Promise<CheckoutStatusResponse> {
    return this.checkout.status(id);
  }

  @Post('webhook')
  @HttpCode(200)
  @ApiOperation({
    summary: "The payment provider's events. Refused unless the provider's signature matches",
  })
  async receive(@Req() request: WebhookRequest): Promise<void> {
    await this.webhook.handle(request.rawBody ?? Buffer.alloc(0), request.headers);
  }
}
