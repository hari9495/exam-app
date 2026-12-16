import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CustomObjectsModule } from '../custom-objects/custom-objects.module';
import { EmployeeHistoryModule } from '../employee-history/employee-history.module';
import { FieldAccessModule } from '../field-access/field-access.module';
import { RulesEngineModule } from '../rules-engine/rules-engine.module';
import { ServiceDeskModule } from '../service-desk/service-desk.module';
import { WorkflowsModule } from '../workflows/workflows.module';
import { CustomButtonsController } from './custom-buttons.controller';
import { CustomButtonsService } from './custom-buttons.service';
import { ObjectRecordType, PersonRecordType } from './record-handlers';

// Answer 3332 (1): custom buttons on record pages, and people and custom object records as manual-only workflow types.
@Module({
  imports: [AuthModule, RulesEngineModule, WorkflowsModule, FieldAccessModule, EmployeeHistoryModule, ServiceDeskModule, CustomObjectsModule],
  controllers: [CustomButtonsController],
  providers: [CustomButtonsService, PersonRecordType, ObjectRecordType],
})
export class CustomButtonsModule {}
