import { CustomObjectsModule } from '../custom-objects/custom-objects.module';
import { Module } from '@nestjs/common';
import { CryptoModule } from '@exam-platform/shared';
import { AuthModule } from '../auth/auth.module';
import { FieldAccessModule } from '../field-access/field-access.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CalcMetricsController } from './calc-metrics.controller';
import { CalcMetricsService } from './calc-metrics.service';
import { AskAnalyticsController } from './ask-analytics.controller';
import { AskAnalyticsService } from './ask-analytics.service';
import { ASK_CLIENT, askClientFromEnv } from '../help/assistant/assistant-client';
import { DashboardsController } from './dashboards.controller';
import { DashboardsService } from './dashboards.service';
import { MetricAlertsController } from './metric-alerts.controller';
import { MetricAlertsService } from './metric-alerts.service';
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
  controllers: [MetricsController, CalcMetricsController, ReportsController, DashboardsController, AskAnalyticsController, MetricAlertsController],
  providers: [
    MetricsService,
    CalcMetricsService,
    ReportsService,
    DashboardsService,
    // Answers 3316 (1), 3317 (4): metric alerts.
    MetricAlertsService,
    // Answer 3336: Ask analytics through YukthiX's own AI key (null when not set: Ask says it needs the AI provider).
    AskAnalyticsService,
    { provide: ASK_CLIENT, useFactory: () => askClientFromEnv() },
    ShownSetsService,
    // Part 6: queued runs and the nightly snapshots.
    { provide: REDIS_CONNECTION, useFactory: createRedisConnection },
    { provide: REPORT_RUNS_QUEUE, useFactory: createReportRunsQueue, inject: [REDIS_CONNECTION] },
    ReportRunsWorkerService,
    ReportSnapshotsService,
  ],
  exports: [MetricsService, ReportsService, ReportSnapshotsService, MetricAlertsService],
})
export class MetricsModule {}
