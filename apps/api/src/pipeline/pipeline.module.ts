import { Module } from '@nestjs/common';
import { HiringModule } from '../hiring/hiring.module';
import { CandidateEmailsModule } from '../candidate-emails/candidate-emails.module';
import { CandidateSmsModule } from '../candidate-sms/candidate-sms.module';
import { CandidateWhatsappModule } from '../candidate-whatsapp/candidate-whatsapp.module';
import { JobsModule } from '../jobs/jobs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ApprovalsModule } from '../approvals/approvals.module';
import { FieldPermissionsModule } from '../field-permissions/field-permissions.module';
import { JobBoardsModule } from '../job-boards/job-boards.module';
import { HrisModule } from '../hris/hris.module';
import { DripModule } from '../drip/drip.module';
import { SurveysModule } from '../surveys/surveys.module';
import { PipelineController } from './pipeline.controller';
import { PipelineFilesController } from './pipeline-files.controller';
import { DocumentsModule } from '../documents/documents.module';
import { PipelinesConfigController } from './pipelines-config.controller';
import { PipelineService } from './pipeline.service';
import { PipelinesService } from './pipelines.service';

@Module({
  // JobsModule -> IntegrationEventsService (candidate.hired fan-out); NotificationsModule -> the
  // in-app @mention notifications created from candidate feedback; ApprovalsModule -> the
  // requisition gate (getChains/submit/isConfigurer/cancelForSubject); FieldPermissionsModule ->
  // getHiddenFields for board/job/csv field-hiding; CandidateSmsModule/CandidateWhatsappModule ->
  // the stage-move SMS + WhatsApp hooks (beside the email hook from CandidateEmailsModule) -- no
  // circular import, each only imports its own provider module.
  // JobBoardsModule -> JobBoardPosterService, to push a job to the org's paid boards when it goes
  // live and retract it when it closes (no circular import; JobBoardsModule imports only CryptoModule).
  imports: [CandidateEmailsModule, CandidateSmsModule, CandidateWhatsappModule, JobsModule, NotificationsModule, ApprovalsModule, FieldPermissionsModule, JobBoardsModule, HrisModule, DripModule, SurveysModule, HiringModule, DocumentsModule],
  controllers: [PipelineController, PipelinesConfigController, PipelineFilesController],
  providers: [PipelineService, PipelinesService],
  exports: [PipelineService, PipelinesService],
})
export class PipelineModule {}
