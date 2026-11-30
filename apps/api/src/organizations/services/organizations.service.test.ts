import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../core/config/env.validation';
import type { ActivityService } from '../../activity/services/activity.service';
import { runInOrganization } from '../../core/org/org-context';
import type { MembershipRepository } from '../repositories/membership.repository';
import type { OrganizationRepository } from '../repositories/organization.repository';
import { OrganizationsService } from './organizations.service';

const actor = { id: 'u1', label: 'Asha' };

function build(changed = true, open: unknown[] = [], name: string | null = 'Acme', adminOf = 0) {
  const memberships = {
    findOpen: vi.fn().mockResolvedValue(open),
    countAdminOf: vi.fn().mockResolvedValue(adminOf),
  } as unknown as MembershipRepository;
  const organizations = {
    markOnboarded: vi.fn().mockResolvedValue(changed),
    findName: vi.fn().mockResolvedValue(name),
    close: vi.fn().mockResolvedValue(undefined),
  } as unknown as OrganizationRepository;
  const activity = { record: vi.fn().mockResolvedValue(undefined) } as unknown as ActivityService;
  const config = { get: () => 3 } as unknown as ConfigService<Env, true>;
  return {
    service: new OrganizationsService(memberships, organizations, activity, config),
    organizations,
    activity,
  };
}

describe('OrganizationsService.listFor', () => {
  it('lists each organisation with the role and whether set-up is over', async () => {
    const { service } = build(true, [
      { organizationId: 'o1', organizationName: 'Acme', role: 'admin', onboarded: true },
      { organizationId: 'o2', organizationName: 'Beta', role: 'auditor', onboarded: false },
    ]);
    expect(await service.listFor('u1')).toEqual({
      organizations: [
        { id: 'o1', name: 'Acme', role: 'admin', onboarded: true },
        { id: 'o2', name: 'Beta', role: 'auditor', onboarded: false },
      ],
    });
  });
});

describe('OrganizationsService.completeOnboarding', () => {
  it('marks the organisation being worked in and writes it to the log', async () => {
    const { service, organizations, activity } = build();
    await runInOrganization('o1', () => service.completeOnboarding(actor));
    expect(organizations.markOnboarded).toHaveBeenCalledWith('o1', expect.any(Date));
    expect(activity.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ONBOARDING_COMPLETED',
        subject: { type: 'organization', id: 'o1' },
      }),
    );
  });

  it('writes nothing when set-up was already over', async () => {
    const { service, activity } = build(false);
    await runInOrganization('o1', () => service.completeOnboarding(actor));
    expect(activity.record).not.toHaveBeenCalled();
  });
});

describe('OrganizationsService.close', () => {
  it('closes the organisation when its name is typed, and writes it to the log first', async () => {
    const { service, organizations, activity } = build();
    await runInOrganization('o1', () => service.close('  Acme ', actor));
    expect(organizations.close).toHaveBeenCalledWith('o1', expect.any(Date));
    expect(activity.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ORGANIZATION_CLOSED',
        subject: { type: 'organization', id: 'o1' },
        details: { name: 'Acme' },
      }),
    );
  });

  it.each(['acme', 'Acme Pvt', ''])('refuses when the name typed is %j', async (typed) => {
    const { service, organizations, activity } = build();
    await expect(runInOrganization('o1', () => service.close(typed, actor))).rejects.toMatchObject({
      code: 'CONFIRMATION_REQUIRED',
    });
    expect(organizations.close).not.toHaveBeenCalled();
    expect(activity.record).not.toHaveBeenCalled();
  });
});

describe('OrganizationsService.assertMayCreate', () => {
  it('lets someone below the limit make another organisation', async () => {
    const { service } = build(true, [], 'Acme', 2);
    await expect(service.assertMayCreate('u1')).resolves.toBeUndefined();
  });

  it('refuses someone who already runs as many as the limit allows', async () => {
    const { service } = build(true, [], 'Acme', 3);
    await expect(service.assertMayCreate('u1')).rejects.toMatchObject({
      code: 'ORGANIZATION_LIMIT',
      params: { limit: 3 },
    });
  });
});
