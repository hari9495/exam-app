import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { DocumentsModule } from '../documents/documents.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PayrollModule } from '../payroll/payroll.module';
import { ServiceDeskModule } from '../service-desk/service-desk.module';
import { RequestEffectsService } from './request-effects.service';
import { CustomRequestsController } from './custom-requests.controller';
import { CustomRequestsService } from './custom-requests.service';
import { RequestTypesController } from './request-types.controller';
import { RequestTypesService } from './request-types.service';

// Platform tools group 1: company-defined request types (P18 forms, approval policies as the route).
@Module({
  imports: [AuthModule, WorkflowModule, DocumentsModule, NotificationsModule, PayrollModule, ServiceDeskModule],
  controllers: [RequestTypesController, CustomRequestsController],
  providers: [RequestTypesService, CustomRequestsService, RequestEffectsService],
  exports: [CustomRequestsService],
})
export class RequestTypesModule {}
