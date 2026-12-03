import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { RequestTypesController } from './request-types.controller';
import { RequestTypesService } from './request-types.service';

// Platform tools group 1: company-defined request types (P18 forms, approval policies as the route).
@Module({
  imports: [AuthModule, WorkflowModule],
  controllers: [RequestTypesController],
  providers: [RequestTypesService],
})
export class RequestTypesModule {}
