import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';
import { REDIS_CONNECTION, createRedisConnection } from '../jobs/redis-connection';
import { NotificationsModule } from '../notifications/notifications.module';
import { RulesEngineModule } from '../rules-engine/rules-engine.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { WorkflowJobsService } from './jobs.service';
import { WorkflowRunner } from './runner.service';
import { WorkflowLedger } from './ledger';
import { WorkflowsController } from './workflows.controller';
import { WorkflowsService } from './workflows.service';

// Workflow runner part 1 (3062, 3071): multi-step workflow definitions and versions, and the run ledger the runner
// moves runs through, and the runner (part 2). A separate module: the single-step automations are not touched.
@Module({
  imports: [AiModule, AuthModule, RulesEngineModule, NotificationsModule, WorkflowModule],
  controllers: [WorkflowsController],
  providers: [{ provide: REDIS_CONNECTION, useFactory: createRedisConnection }, WorkflowsService, WorkflowLedger, WorkflowRunner, WorkflowJobsService],
  exports: [WorkflowLedger, WorkflowRunner],
})
export class WorkflowsModule {}
