import { CustomObjectsModule } from '../custom-objects/custom-objects.module';
import { Module } from '@nestjs/common';
import { CryptoModule } from '@exam-platform/shared';
import { AuthModule } from '../auth/auth.module';
import { FieldAccessModule } from '../field-access/field-access.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CalcMetricsController } from './calc-metrics.controller';
import { CalcMetricsService } from './calc-metrics.service';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ShownSetsService } from './shown-sets.service';

// Report builder part 1: the metric layer and the metric explorer; part 2: built reports; part 4: the metric catalogue
// and calculated metrics (report-builder-design.md).
@Module({
  imports: [AuthModule, CryptoModule, FieldAccessModule, NotificationsModule, CustomObjectsModule],
  controllers: [MetricsController, CalcMetricsController, ReportsController],
  providers: [MetricsService, CalcMetricsService, ReportsService, ShownSetsService],
  exports: [MetricsService, ReportsService],
})
export class MetricsModule {}
