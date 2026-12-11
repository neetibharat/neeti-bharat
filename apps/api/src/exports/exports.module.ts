import { BillingModule } from '../billing/billing.module';
import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { StorageModule } from '../core/storage/storage.module';
import { FrameworksModule } from '../frameworks/frameworks.module';
import { ExportsController } from './controllers/exports.controller';
import { ExportRepository } from './repositories/export.repository';
import { AuditPackService } from './services/audit-pack.service';
import { EvidencePackService } from './services/evidence-pack.service';
import { ExportService } from './services/export.service';

@Module({
  imports: [ActivityModule, BillingModule, FrameworksModule, StorageModule],
  controllers: [ExportsController],
  providers: [ExportService, AuditPackService, EvidencePackService, ExportRepository],
})
export class ExportsModule {}
