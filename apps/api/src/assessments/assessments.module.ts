import { Module } from '@nestjs/common';
import { StorageModule } from '@exam-platform/shared';
import { ExamsModule } from '../exams/exams.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiModule } from '../ai/ai.module';
import { JdSkillsClient } from './tests/jd-test';
import { EmailModule } from '../email/email.module';
import { ExamRuntimeClientModule } from '../exam-runtime-client/exam-runtime-client.module';
import { AsmtTestsController } from './tests/asmt-tests.controller';
import { AsmtTestsService } from './tests/asmt-tests.service';
import { IntegrityReviewController } from './integrity/integrity-review.controller';
import { IdReviewController } from './integrity/id-review.controller';
import { IdReviewService } from './integrity/id-review.service';
import { SlotsController } from './slots/slots.controller';
import { SlotsService } from './slots/slots.service';
import { CentresController, PublicInvigilatorPortalController } from './centres/centres.controller';
import { CentresService } from './centres/centres.service';
import { CapacityPlanController, ProctorPlannerController } from './planner/planner.controller';
import { CapacityPlanService } from './planner/capacity-plan.service';
import { ProctorPlannerService } from './planner/proctor-planner.service';
import { InvigilatorPortalService } from './centres/invigilator-portal.service';
import { AuthModule } from '../auth/auth.module';
import { FaceEnrolmentModule } from '../face-enrolment/face-enrolment.module';
import { IntegrityReviewService } from './integrity/integrity-review.service';
import { IntegrityReportsService } from './integrity/integrity-reports.service';

// Assessments AS-2: the test builder's own routes (/asmt/tests); the engine stays in ExamsModule. AS-5: integrity review.
@Module({
  imports: [AuthModule, ExamsModule, NotificationsModule, AiModule, EmailModule, ExamRuntimeClientModule, StorageModule, FaceEnrolmentModule],
  controllers: [AsmtTestsController, IntegrityReviewController, IdReviewController, SlotsController, CentresController, PublicInvigilatorPortalController, ProctorPlannerController, CapacityPlanController],
  providers: [AsmtTestsService, IntegrityReviewService, IdReviewService, SlotsService, CentresService, InvigilatorPortalService, ProctorPlannerService, CapacityPlanService, JdSkillsClient, IntegrityReportsService],
})
export class AssessmentsModule {}
