import { Module } from '@nestjs/common';
import { CryptoModule } from '@exam-platform/shared';
import { AuthModule } from '../auth/auth.module';
import { EmployeeHistoryModule } from '../employee-history/employee-history.module';
import { FieldAccessModule } from '../field-access/field-access.module';
import { DocumentsModule } from '../documents/documents.module';
import { CustomObjectsAdminController, CustomRecordsController } from './custom-objects.controller';
import { CustomObjectsService } from './custom-objects.service';

// Item 103 part 1: custom objects (definitions, versions, records through the one scope predicate and field access).
@Module({
  imports: [AuthModule, CryptoModule, EmployeeHistoryModule, FieldAccessModule, DocumentsModule],
  controllers: [CustomObjectsAdminController, CustomRecordsController],
  providers: [CustomObjectsService],
  exports: [CustomObjectsService],
})
export class CustomObjectsModule {}
