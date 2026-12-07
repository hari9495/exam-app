import { Module } from '@nestjs/common';
import { CryptoModule } from '@exam-platform/shared';
import { AuthModule } from '../auth/auth.module';
import { EmployeeHistoryModule } from '../employee-history/employee-history.module';
import { FieldAccessModule } from '../field-access/field-access.module';
import { DocumentsModule } from '../documents/documents.module';
import { CustomObjectsAdminController, CustomRecordsController } from './custom-objects.controller';
import { PublicObjectRecordsController } from './public-object-records.controller';
import { ApiUsageModule } from '../api-usage/api-usage.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { CustomObjectsService } from './custom-objects.service';
import { ObjectPackagesController } from './object-packages.controller';
import { ObjectPackagesService } from './object-packages.service';

// Item 103 part 1: custom objects (definitions, versions, records through the one scope predicate and field access).
@Module({
  imports: [AuthModule, CryptoModule, EmployeeHistoryModule, FieldAccessModule, DocumentsModule, ApiUsageModule, WebhooksModule],
  controllers: [CustomObjectsAdminController, CustomRecordsController, PublicObjectRecordsController, ObjectPackagesController],
  providers: [CustomObjectsService, ObjectPackagesService],
  exports: [CustomObjectsService],
})
export class CustomObjectsModule {}
