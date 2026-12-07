import { Module } from '@nestjs/common';
import { CryptoModule } from '@exam-platform/shared';
import { AuthModule } from '../auth/auth.module';
import { FieldAccessModule } from '../field-access/field-access.module';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ShownSetsService } from './shown-sets.service';

// Report builder part 1: the metric layer and the metric explorer; part 2: built reports (report-builder-design.md).
@Module({
  imports: [AuthModule, CryptoModule, FieldAccessModule],
  controllers: [MetricsController, ReportsController],
  providers: [MetricsService, ReportsService, ShownSetsService],
  exports: [MetricsService, ReportsService],
})
export class MetricsModule {}
