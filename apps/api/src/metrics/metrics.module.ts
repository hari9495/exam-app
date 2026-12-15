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
import { REDIS_CONNECTION, createRedisConnection } from '../jobs/redis-connection';
import { REPORT_RUNS_QUEUE, createReportRunsQueue } from './report-runs.queue';
import { ReportRunsWorkerService } from './report-runs.worker.service';
import { ReportSnapshotsService } from './snapshots';

// Report builder part 1: the metric layer and the metric explorer; part 2: built reports; part 4: the metric catalogue
// and calculated metrics; part 6: queued runs and snapshots (report-builder-design.md).
@Module({
  imports: [AuthModule, CryptoModule, FieldAccessModule, NotificationsModule, CustomObjectsModule],
  controllers: [MetricsController, CalcMetricsController, ReportsController],
  providers: [
    MetricsService,
    CalcMetricsService,
    ReportsService,
    ShownSetsService,
    // Part 6: queued runs and the nightly snapshots.
    { provide: REDIS_CONNECTION, useFactory: createRedisConnection },
    { provide: REPORT_RUNS_QUEUE, useFactory: createReportRunsQueue, inject: [REDIS_CONNECTION] },
    ReportRunsWorkerService,
    ReportSnapshotsService,
  ],
  exports: [MetricsService, ReportsService, ReportSnapshotsService],
})
export class MetricsModule {}
