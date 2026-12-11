import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { BillingModule } from '../billing/billing.module';
import { MailModule } from '../core/mail/mail.module';
import { UsersModule } from '../users/users.module';
import { InvitationRepository } from './repositories/invitation.repository';
import { InvitationMailer } from './services/invitation-mailer';
import { InvitationService } from './services/invitation.service';

@Module({
  imports: [BillingModule, MailModule, ActivityModule, UsersModule],
  providers: [InvitationService, InvitationMailer, InvitationRepository],
  exports: [InvitationService],
})
export class InvitationsModule {}
