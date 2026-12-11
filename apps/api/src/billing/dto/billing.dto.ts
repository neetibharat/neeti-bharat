import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BILLING_NAME_MAX_LENGTH, GSTIN_PATTERN, INVOICE_PAGE_SIZE } from '@neeti-bharat/shared';
import { z } from 'zod';

const blankToUndefined = (value: unknown) => (value === '' ? undefined : value);

export const checkoutSchema = z.object({
  planKey: z.string().trim().min(1).max(60),
  email: z.email().max(254),
  name: z.string().trim().min(1).max(BILLING_NAME_MAX_LENGTH),
  company: z.preprocess(
    blankToUndefined,
    z.string().trim().max(BILLING_NAME_MAX_LENGTH).optional(),
  ),
  gstin: z.preprocess(
    blankToUndefined,
    z.string().trim().toUpperCase().regex(GSTIN_PATTERN).optional(),
  ),
});

export const subscribeSchema = z.object({ planKey: z.string().trim().min(1).max(60) });

export const listInvoicesSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(INVOICE_PAGE_SIZE),
});

export type ListInvoicesQuery = z.output<typeof listInvoicesSchema>;
export type CheckoutInput = z.output<typeof checkoutSchema>;
export type SubscribeInput = z.output<typeof subscribeSchema>;

// Swagger reads the request shape from these classes; validation uses the schemas above.
export class CheckoutDto {
  @ApiProperty({ example: 'growth', description: 'The key of a plan from the plans list.' })
  planKey!: string;

  @ApiProperty({ description: 'Who may sign in on the strength of this purchase.' })
  email!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ description: 'The company the invoice is for.' })
  company?: string;

  @ApiPropertyOptional({ description: 'GST number, checked for its format only.' })
  gstin?: string;
}

export class SubscribeDto {
  @ApiProperty({ example: 'growth' })
  planKey!: string;
}
