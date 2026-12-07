import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FieldAccessModule } from '../field-access/field-access.module';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

// Report builder part 1: the metric layer and the metric explorer (report-builder-design.md).
@Module({
  imports: [AuthModule, FieldAccessModule],
  controllers: [MetricsController],
  providers: [MetricsService],
  exports: [MetricsService],
})
export class MetricsModule {}
