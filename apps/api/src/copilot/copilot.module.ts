import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { TimeModule } from '../time/time.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { PoliciesModule } from '../policies/policies.module';
import { ExpensesModule } from '../expenses/expenses.module';
import { ServiceDeskModule } from '../service-desk/service-desk.module';
import { CopilotController } from './copilot.controller';
import { CopilotService } from './copilot.service';

// Copilot part 1 (copilot-design.md section 11): the company copilot's core. Its read tools use the services of the
// modules they read (Time, Workflow, Policies); part 2's actions use Time, Expenses and the help desk's own services;
// model calls go through AiModule (the company's provider and credits).
@Module({
  imports: [AuthModule, AiModule, TimeModule, WorkflowModule, PoliciesModule, ExpensesModule, ServiceDeskModule],
  providers: [CopilotService],
  controllers: [CopilotController],
  exports: [CopilotService],
})
export class CopilotModule {}
