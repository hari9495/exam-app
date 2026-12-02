import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RulesEngineModule } from '../rules-engine/rules-engine.module';
import { AutomationsAdminService } from './automations-admin.service';
import { LookupsValidationService } from './lookups-validation.service';
import { RulesAdminController } from './rules-admin.controller';

// Platform tools group 3: rules, validation, lookups and "why" over the shared P19 engine (company-wide admin).
@Module({
  imports: [AuthModule, RulesEngineModule],
  controllers: [RulesAdminController],
  providers: [AutomationsAdminService, LookupsValidationService],
})
export class RulesAdminModule {}
