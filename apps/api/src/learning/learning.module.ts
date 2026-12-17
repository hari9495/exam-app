import { Module } from '@nestjs/common';
import { CryptoModule, StorageModule } from '@exam-platform/shared';
import { AuthModule } from '../auth/auth.module';
import { DocumentsModule } from '../documents/documents.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { LearningController } from './learning.controller';
import { LearningService } from './learning.service';
import { LearningAssignService } from './learning-assign.service';
import { LearningReportsService } from './learning-reports.service';
import { LearningSessionsService } from './learning-sessions.service';
import { LearningFeedbackService } from './learning-feedback.service';
import { LearningSkillsService } from './learning-skills.service';
import { ScormContentController } from './scorm-content.controller';
import { PoliciesModule } from '../policies/policies.module';
import { LearningSavedService } from './learning-saved.service';
import { ContentTagsController } from './content-tags.controller';
import { ContentTagsService } from './content-tags.service';

// Learning, the core (LRN-01 My learning and catalogue, LRN-02 player, LRN-03 course builder, LRN-07 assignment
// rules, LRN-08 compliance, the manager's team view and the PPL-03 Learning tab). The daily check (rules, renewals,
// reminders and escalation) runs on the scheduled sweeps. SCORM package files are served on their own origin (2781).
@Module({
  imports: [AuthModule, CryptoModule, DocumentsModule, NotificationsModule, WorkflowModule, StorageModule, PoliciesModule],
  controllers: [LearningController, ScormContentController, ContentTagsController],
  providers: [LearningService, LearningSavedService, ContentTagsService, LearningAssignService, LearningReportsService, LearningSessionsService, LearningFeedbackService, LearningSkillsService],
  exports: [LearningAssignService, LearningReportsService],
})
export class LearningModule {}
