import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RulesEngineModule } from '../rules-engine/rules-engine.module';
import { WorkflowLedger } from './ledger';
import { WorkflowsController } from './workflows.controller';
import { WorkflowsService } from './workflows.service';

// Workflow runner part 1 (3062, 3071): multi-step workflow definitions and versions, and the run ledger the runner
// (part 2) moves runs through. A separate module: the single-step automations are not touched.
@Module({
  imports: [AuthModule, RulesEngineModule],
  controllers: [WorkflowsController],
  providers: [WorkflowsService, WorkflowLedger],
  exports: [WorkflowLedger],
})
export class WorkflowsModule {}
