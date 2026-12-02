import { Module } from '@nestjs/common';
import { CryptoModule, AuditModule } from '@exam-platform/shared';
import { JobsModule } from '../jobs/jobs.module';
import { ConnectedAppsController } from './connected-apps.controller';
import { ConnectedAppsService } from './connected-apps.service';
import { DevelopersController } from './developers.controller';
import { DevelopersService } from './developers.service';

@Module({
  imports: [CryptoModule, AuditModule, JobsModule], // JobsModule provides IntegrationEventsService (enqueueTest)
  controllers: [ConnectedAppsController, DevelopersController],
  providers: [ConnectedAppsService, DevelopersService],
})
export class IntegrationsModule {}
