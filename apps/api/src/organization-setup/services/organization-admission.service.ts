import { Injectable } from '@nestjs/common';
import { BillingService } from '../../billing/services/billing.service';
import { OrganizationsService } from '../../organizations/services/organizations.service';

interface Person {
  id: string;
  email: string;
}

/** Decides who may start an organisation and puts what they have paid for on it. */
@Injectable()
export class OrganizationAdmissionService {
  constructor(
    private readonly limits: OrganizationsService,
    private readonly billing: BillingService,
  ) {}

  /** Refuses someone with nothing paid to put it on, or who already runs as many organisations as the install allows. */
  async assertMayCreate(person: Person): Promise<void> {
    await this.billing.assertMayCreateOrganization(person);
    // On an install that charges, the plan sets how many organisations there can be.
    if (!this.billing.enabled) await this.limits.assertMayCreate(person.id);
  }

  /** Puts the person's paid subscription on the organisation they have just made. */
  claimSubscription(person: Person, organizationId: string): Promise<void> {
    return this.billing.claimFor(person, organizationId);
  }
}
