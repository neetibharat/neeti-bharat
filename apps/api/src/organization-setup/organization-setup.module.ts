import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { BillingModule } from '../billing/billing.module';
import { FrameworksModule } from '../frameworks/frameworks.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { PeopleModule } from '../people/people.module';
import { OrganizationSetupController } from './controllers/organization-setup.controller';
import { OrganizationAdmissionService } from './services/organization-admission.service';
import { OrganizationSetupService } from './services/organization-setup.service';

@Module({
  imports: [ActivityModule, BillingModule, FrameworksModule, OrganizationsModule, PeopleModule],
  controllers: [OrganizationSetupController],
  providers: [OrganizationSetupService, OrganizationAdmissionService],
})
export class OrganizationSetupModule {}
