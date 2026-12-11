import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../core/config/env.validation';
import { MailService } from '../../core/mail/mail.service';
import { renderMail } from '../../core/mail/templates';
import type { Invitation } from '../../generated/prisma/client';
import { InvitationRepository } from '../repositories/invitation.repository';

export const INVITATION_DAYS = 7;

/** Sends the email that asks someone to join an organisation. */
@Injectable()
export class InvitationMailer {
  constructor(
    private readonly mail: MailService,
    private readonly config: ConfigService<Env, true>,
    private readonly invitations: InvitationRepository,
  ) {}

  async send(invitation: Invitation, inviter: string): Promise<void> {
    await this.mail.send({
      to: invitation.email,
      ...renderMail('en', 'invitation', {
        url: this.config.get('WEB_ORIGIN', { infer: true }),
        days: INVITATION_DAYS,
        organization: await this.invitations.organizationName(),
        inviter,
        role: invitation.role,
      }),
    });
  }
}
