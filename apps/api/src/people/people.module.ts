import { FieldAccessModule } from '../field-access/field-access.module';
import { AttritionController } from './attrition.controller';
import { AttritionService } from './attrition.service';
import { DocumentsModule } from '../documents/documents.module';
import { CustomFieldsModule } from '../custom-fields/custom-fields.module';
import { Module } from '@nestjs/common';
import { CryptoModule } from '@exam-platform/shared';
import { EmployeeHistoryModule } from '../employee-history/employee-history.module';
import { EmailModule } from '../email/email.module';
import { ProfileService } from './profile.service';
import { BulkChangesService } from './bulk-changes.service';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';
import { WorkforceController } from './workforce.controller';
import { WorkforceService } from './workforce.service';
import { WorkforceJobs } from './workforce-jobs';
import { EmployeeImportController } from './employee-import.controller';
import { EmployeeImportService } from './employee-import.service';
import { RestructureController } from './restructure.controller';
import { RestructureService } from './restructure.service';
import { EmployeeImportDraftsService } from './employee-import-drafts.service';
import { REDIS_CONNECTION, createRedisConnection } from '../jobs/redis-connection';
import { NotificationsModule } from '../notifications/notifications.module';
import { IdentityChecksService } from './identity-checks.service';
import { WorkAuthService } from './work-auth.service';
import { DisabilityService } from './disability.service';
import { SamePersonService } from './same-person.service';
import { ErasureService } from './erasure.service';
import { BfsiService } from './bfsi.service';
import { BfsiController } from './bfsi.controller';
import { PreclearanceService } from './preclearance.service';
import { PersonPanelsController } from './person-panels.controller';
import { PayAccessController } from './pay-access.controller';
import { PayAccessService } from './pay-access.service';
import { CandidateDataRequestsController, DataRequestsController } from './data-requests.controller';
import { DataRequestsService } from './data-requests.service';
import { WorkflowModule } from '../workflow/workflow.module';
import { OrgStructureModule } from '../org-structure/org-structure.module';
import { AuthModule } from '../auth/auth.module';
import { ServiceDeskModule } from '../service-desk/service-desk.module';

// People core on top of the P06 history engine (step 2c): directory, org chart, team, persons, probation and
// bulk changes; the record by sensitivity class with self-service and identity / bank change requests (step 2d,
// P02 §4.4–4.5). Exports PeopleService for the daily probation sweep.
@Module({
  imports: [EmployeeHistoryModule, FieldAccessModule, CryptoModule, EmailModule, DocumentsModule, CustomFieldsModule, NotificationsModule, WorkflowModule, OrgStructureModule, AuthModule, ServiceDeskModule],
  providers: [AttritionService, PeopleService, BulkChangesService, ProfileService, WorkforceService, WorkforceJobs, EmployeeImportService, EmployeeImportDraftsService, RestructureService, IdentityChecksService, WorkAuthService, DisabilityService, SamePersonService, ErasureService, BfsiService, PreclearanceService, PayAccessService, DataRequestsService, { provide: REDIS_CONNECTION, useFactory: createRedisConnection }],
  controllers: [AttritionController, PeopleController, WorkforceController, EmployeeImportController, RestructureController, PersonPanelsController, BfsiController, PayAccessController, DataRequestsController, CandidateDataRequestsController],
  exports: [PeopleService, ProfileService, EmployeeImportDraftsService, ErasureService, DataRequestsService],
})
export class PeopleModule {}
