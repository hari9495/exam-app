import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { DocumentsModule } from '../documents/documents.module';
import { CustomRequestsController } from './custom-requests.controller';
import { CustomRequestsService } from './custom-requests.service';
import { RequestTypesController } from './request-types.controller';
import { RequestTypesService } from './request-types.service';

// Platform tools group 1: company-defined request types (P18 forms, approval policies as the route).
@Module({
  imports: [AuthModule, WorkflowModule, DocumentsModule],
  controllers: [RequestTypesController, CustomRequestsController],
  providers: [RequestTypesService, CustomRequestsService],
})
export class RequestTypesModule {}
