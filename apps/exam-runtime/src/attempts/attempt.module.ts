import { Module } from '@nestjs/common';
import { AuditModule, StorageModule, CryptoModule } from '@exam-platform/shared';
import { GradingModule } from '../grading/grading.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { CodeExecutionModule } from '../code-execution/code-execution.module';
import { FaceModule } from '../face/face.module';
import { BillingModule } from '../billing/billing.module';
import { ApiInternalClientModule } from '../api-internal-client/api-internal-client.module';
import { AttemptController } from './attempt.controller';
import { AttemptService } from './attempt.service';
import { SlotBookingService } from './slot-booking.service';
import { DeliveryService } from './delivery.service';
import { AccommodationService } from './accommodation.service';
import { PrivacyService } from './privacy.service';
import { AssistantService } from './assistant.service';
import { PhoneCheckinController } from './phone-checkin.controller';
import { PhoneCheckinService } from './phone-checkin.service';

@Module({
  imports: [
    GradingModule,
    MonitoringModule,
    AuditModule,
    CodeExecutionModule,
    StorageModule,
    CryptoModule,
    FaceModule,
    BillingModule,
    ApiInternalClientModule,
  ],
  controllers: [AttemptController, PhoneCheckinController],
  providers: [AttemptService, DeliveryService, AccommodationService, PrivacyService, AssistantService, PhoneCheckinService, SlotBookingService],
})
export class AttemptModule {}
