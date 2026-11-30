import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { OrganizationListResponse } from '@neeti-bharat/shared';
import { ActivityService, type ActivityActor } from '../../activity/services/activity.service';
import { AppException } from '../../core/common/app.exception';
import type { Env } from '../../core/config/env.validation';
import { currentOrganizationId } from '../../core/org/org-context';
import { ReadinessRepository } from '../../readiness/repositories/readiness.repository';
import { MembershipRepository } from '../repositories/membership.repository';
import { OrganizationRepository } from '../repositories/organization.repository';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly memberships: MembershipRepository,
    private readonly organizations: OrganizationRepository,
    private readonly activity: ActivityService,
    private readonly config: ConfigService<Env, true>,
    private readonly readiness: ReadinessRepository,
  ) {}

  /** Refuses another organisation to someone who already runs as many as `MAX_ORGANIZATIONS_PER_USER` allows. */
  async assertMayCreate(userId: string): Promise<void> {
    const limit = this.config.get('MAX_ORGANIZATIONS_PER_USER', { infer: true });
    if ((await this.memberships.countAdminOf(userId)) >= limit) {
      throw new AppException('ORGANIZATION_LIMIT', HttpStatus.CONFLICT, { limit });
    }
  }

  /** The organisations a person can open, with their role in each. */
  async listFor(userId: string): Promise<OrganizationListResponse> {
    const open = await this.memberships.findOpen(userId);
    return {
      organizations: open.map((membership) => ({
        id: membership.organizationId,
        name: membership.organizationName,
        role: membership.role,
        onboarded: membership.onboarded,
      })),
    };
  }

  /**
   * Closes the organisation the request is for, when the name typed is its own. The activity log keeps the closing
   * and everything before it: closing hides an organisation and erases nothing.
   */
  async close(typedName: string, actor: ActivityActor): Promise<void> {
    const organizationId = currentOrganizationId();
    const name = await this.organizations.findName(organizationId);
    if (name === null || typedName.trim() !== name) {
      throw new AppException('CONFIRMATION_REQUIRED', HttpStatus.PRECONDITION_REQUIRED);
    }
    await this.activity.record({
      actor,
      action: 'ORGANIZATION_CLOSED',
      subject: { type: 'organization', id: organizationId },
      details: { name },
    });
    await this.organizations.close(organizationId, new Date());
  }

  /**
   * Ends the set-up that follows creating an organisation. It cannot be skipped: the readiness check must have been
   * taken. Asking again once set-up is over changes nothing, even for an organisation that never took the check.
   */
  async completeOnboarding(actor: ActivityActor): Promise<void> {
    const organizationId = currentOrganizationId();
    if (
      !(await this.organizations.isOnboarded(organizationId)) &&
      !(await this.readiness.exists())
    ) {
      throw new AppException('ONBOARDING_INCOMPLETE', HttpStatus.CONFLICT);
    }
    if (!(await this.organizations.markOnboarded(organizationId, new Date()))) return;
    await this.activity.record({
      actor,
      action: 'ONBOARDING_COMPLETED',
      subject: { type: 'organization', id: organizationId },
    });
  }
}
