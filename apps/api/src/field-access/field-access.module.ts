import { Module } from '@nestjs/common';
import { EmployeeHistoryModule } from '../employee-history/employee-history.module';
import { FieldAccessController } from './field-access.controller';
import { FieldAccessService } from './field-access.service';

// Item 106: field access caps (the ONE gate every read of a governed employee-record field goes through) and its admin.
@Module({
  imports: [EmployeeHistoryModule],
  controllers: [FieldAccessController],
  providers: [FieldAccessService],
  exports: [FieldAccessService],
})
export class FieldAccessModule {}
