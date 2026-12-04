import { Module } from '@nestjs/common';
import { EmployeeHistoryModule } from '../employee-history/employee-history.module';
import { PeopleModule } from '../people/people.module';
import { REDIS_CONNECTION, createRedisConnection } from '../jobs/redis-connection';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';
import { HomeSnapshotJobs } from './home-snapshot.jobs';
import { HomeLayoutService } from './home-layout.service';
import { FieldAccessModule } from '../field-access/field-access.module';

// Global search (Ctrl K), the side-menu counts and the Home for the YukthiX app frame.
@Module({
  imports: [EmployeeHistoryModule, PeopleModule, FieldAccessModule],
  providers: [WorkspaceService, HomeSnapshotJobs, HomeLayoutService, { provide: REDIS_CONNECTION, useFactory: createRedisConnection }],
  controllers: [WorkspaceController],
})
export class WorkspaceModule {}
