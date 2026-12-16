import { AccountModule } from './account/account.module';
import { recordRequestChannel } from '@exam-platform/shared';
import { ServiceDeskModule } from './service-desk/service-desk.module';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, HttpAdapterHost } from '@nestjs/core';
import { SupportMaskInterceptor } from './hiring/support-mask.interceptor';
import { ContainmentInterceptor } from './platform/containment';
import { ModuleGateInterceptor } from './org-structure/modules';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, seconds } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import Redis from 'ioredis';
import { whenReady } from './jobs/redis-connection';
import {
  PrismaModule,
  AuditModule,
  SystemEventsModule,
  SystemEventsService,
  SystemEventsExceptionFilter,
  PrismaService,
  HealthService,
  SentryReporter,
} from '@exam-platform/shared';
import { HttpExceptionFilter } from './http-exception.filter';
import { HealthController } from './health/health.controller';
import { RbacModule } from './rbac/rbac.module';
import { AuthModule } from './auth/auth.module';
import { SetupModule } from './setup/setup.module';
import { LeadsModule } from './leads/leads.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { UsersModule } from './users/users.module';
import { UserGroupsModule } from './user-groups/user-groups.module';
import { QuestionsModule } from './questions/questions.module';
import { ExamsModule } from './exams/exams.module';
import { AsmtDeliveryModule } from './assessments/delivery/delivery.module';
import { AsmtCampusModule } from './assessments/campus/campus.module';
import { AsmtMarkingModule } from './assessments/marking/marking.module';
import { BeforeTestModule } from './assessments/before-test/before-test.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { CandidatesModule } from './candidates/candidates.module';
import { InvitationsModule } from './invitations/invitations.module';
import { WalkInModule } from './walk-in/walk-in.module';
import { WalkInGroupsModule } from './walk-in-groups/walk-in-groups.module';
import { DrivesModule } from './drives/drives.module';
import { PipelineModule } from './pipeline/pipeline.module';
import { CandidateEmailsModule } from './candidate-emails/candidate-emails.module';
import { BulkCandidateEmailModule } from './bulk-candidate-email/bulk-candidate-email.module';
import { DripModule } from './drip/drip.module';
import { ReferralsModule } from './referrals/referrals.module';
import { InternalApplicationsModule } from './internal-applications/internal-applications.module';
import { SurveysModule } from './surveys/surveys.module';
import { ResultReleaseModule } from './result-release/result-release.module';
import { CertificatesModule } from './certificates/certificates.module';
import { CandidateSmsModule } from './candidate-sms/candidate-sms.module';
import { CandidateWhatsappModule } from './candidate-whatsapp/candidate-whatsapp.module';
import { AttemptsAdminModule } from './attempts-admin/attempts-admin.module';
import { ReportsModule } from './reports/reports.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { JobsModule } from './jobs/jobs.module';
import { ScheduledSweepsModule } from './jobs/scheduled-sweeps.module';
import { PublicApplicationsModule } from './public-applications/public-applications.module';
import { AuditQueryModule } from './audit/audit-query.module';
import { SystemEventsQueryModule } from './system-events/system-events.module';
import { PublicApiModule } from './public-api/public-api.module';
import { FaceEnrolmentModule } from './face-enrolment/face-enrolment.module';
import { ProctoringRetentionModule } from './proctoring-retention/proctoring-retention.module';
import { ItemAnalyticsModule } from './analytics/item-analytics.module';
import { PipelineAnalyticsModule } from './analytics/pipeline-analytics.module';
import { OffersModule } from './offers/offers.module';
import { InterviewsModule } from './interviews/interviews.module';
import { AiModule } from './ai/ai.module';
import { CandidateSearchModule } from './candidate-search/candidate-search.module';
import { TalentModule } from './talent/talent.module';
import { TalentCrmModule } from './talent-crm/talent-crm.module';
import { StaffingModule } from './staffing/staffing.module';
import { ProjectsModule } from './projects/projects.module';
import { VisitorsModule } from './visitors/visitors.module';
import { InterviewingModule } from './interviewing/interviewing.module';
import { CandidateFitModule } from './candidate-fit/candidate-fit.module';
import { BillingModule } from './billing/billing.module';
import { IntegrationsModule } from './integrations/integrations.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { CustomFieldsModule } from './custom-fields/custom-fields.module';
import { OrgStructureModule } from './org-structure/org-structure.module';
import { EmployeeHistoryModule } from './employee-history/employee-history.module';
import { GlobalModule } from './global/global.module';
import { AccessModule } from './access/access.module';
import { HelpModule } from './help/help.module';
import { AssistantModule } from './help/assistant/assistant.module';
import { CopilotModule } from './copilot/copilot.module';
import { PeopleModule } from './people/people.module';
import { MetricsModule } from './metrics/metrics.module';
import { CustomButtonsModule } from './custom-buttons/custom-buttons.module';
import { WebFormsModule } from './web-forms/web-forms.module';
import { PositionsModule } from './positions/positions.module';
import { WorkspaceModule } from './workspace/workspace.module';
import { FieldPermissionsModule } from './field-permissions/field-permissions.module';
import { RecycleBinModule } from './recycle-bin/recycle-bin.module';
import { RemindersModule } from './reminders/reminders.module';
import { ScheduledReportsModule } from './scheduled-reports/scheduled-reports.module';
import { ApiUsageModule } from './api-usage/api-usage.module';
import { PermissionProfilesModule } from './permission-profiles/permission-profiles.module';
import { JobBoardsModule } from './job-boards/job-boards.module';
import { AgenciesModule } from './agencies/agencies.module';
import { AgencyPortalModule } from './agency-portal/agency-portal.module';
import { AgencySubmissionsModule } from './agency-submissions/agency-submissions.module';
import { CalendarSyncModule } from './calendar-sync/calendar-sync.module';
import { PlatformModule } from './platform/platform.module';
import { EmailTemplatesModule } from './email-templates/email-templates.module';
import { TimeModule } from './time/time.module';
import { PayrollModule } from './payroll/payroll.module';
import { DocumentsModule } from './documents/documents.module';
import { LifecycleModule } from './lifecycle/lifecycle.module';
import { ExpensesModule } from './expenses/expenses.module';
import { PoliciesModule } from './policies/policies.module';
import { EngageModule } from './engage/engage.module';
import { SpeakupModule } from './speakup/speakup.module';
import { AccidentsModule } from './accidents/accidents.module';
import { ContractLabourModule } from './contract-labour/contract-labour.module';
import { DisputesModule } from './disputes/disputes.module';
import { CasesModule } from './cases/cases.module';
import { PerformanceModule } from './performance/performance.module';
import { LearningModule } from './learning/learning.module';
import { LibraryModule } from './library/library.module';
import { StatutoryModule } from './statutory/statutory.module';
import { RulesAdminModule } from './rules-admin/rules-admin.module';
import { RequestTypesModule } from './request-types/request-types.module';
import { FieldAccessModule } from './field-access/field-access.module';
import { CustomObjectsModule } from './custom-objects/custom-objects.module';
import { WorkflowsModule } from './workflows/workflows.module';
import { DEFAULT_THROTTLE_LIMIT } from './rate-limit-tiers';
import { FailOpenThrottlerGuard } from './fail-open-throttler.guard';
import { SentryShutdownFlush } from './sentry-shutdown.provider';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      useFactory: async () => {
        // Fast-fail options: ioredis defaults (offline queue + 20 retries/request) would
        // stall every request ~10s during a Redis outage before FailOpenThrottlerGuard's
        // fail-open path engages -- reject immediately instead.
        const storage = new ThrottlerStorageRedisService(process.env.REDIS_URL ?? 'redis://localhost:6379', {
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
        });
        // Connected before the first request, so a fresh app does not skip rate limits while it connects.
        await whenReady(storage.redis as Redis);
        return { throttlers: [{ name: 'default', ttl: seconds(60), limit: DEFAULT_THROTTLE_LIMIT }], storage };
      },
    }),
    PrismaModule,
    RbacModule,
    AuditModule,
    SystemEventsModule,
    AuditQueryModule,
    SystemEventsQueryModule,
    AuthModule,
    SetupModule,
    LeadsModule,
    OrganizationsModule,
    UsersModule,
    UserGroupsModule,
    QuestionsModule,
    ExamsModule,
    AsmtDeliveryModule,
    AsmtCampusModule,
    AsmtMarkingModule,
    BeforeTestModule,
    AssessmentsModule,
    CandidatesModule,
    InvitationsModule,
    WalkInModule,
    WalkInGroupsModule,
    DrivesModule,
    PipelineModule,
    CandidateEmailsModule,
    BulkCandidateEmailModule,
    DripModule,
    ReferralsModule,
    InternalApplicationsModule,
    SurveysModule,
    ResultReleaseModule,
    CertificatesModule,
    CandidateSmsModule,
    CandidateWhatsappModule,
    AttemptsAdminModule,
    ReportsModule,
    DashboardModule,
    JobsModule,
    ScheduledSweepsModule,
    PublicApplicationsModule,
    PublicApiModule,
    FaceEnrolmentModule,
    ProctoringRetentionModule,
    ItemAnalyticsModule,
    PipelineAnalyticsModule,
    OffersModule,
    InterviewsModule,
    AiModule,
    CandidateSearchModule,
    TalentModule,
    TalentCrmModule,
    InterviewingModule,
    StaffingModule,
    ProjectsModule,
    VisitorsModule,
    CandidateFitModule,
    BillingModule,
    IntegrationsModule,
    NotificationsModule,
    ApprovalsModule,
    CustomFieldsModule,
    OrgStructureModule,
    EmployeeHistoryModule,
    GlobalModule,
    PeopleModule,
    MetricsModule,
    CustomButtonsModule,
    WebFormsModule,
    PositionsModule,
    ServiceDeskModule,
    AccessModule,
    HelpModule,
    AssistantModule,
    CopilotModule,
    FieldPermissionsModule,
    RecycleBinModule,
    RemindersModule,
    ScheduledReportsModule,
    ApiUsageModule,
    PermissionProfilesModule,
    JobBoardsModule,
    AgenciesModule,
    AgencyPortalModule,
    AgencySubmissionsModule,
    CalendarSyncModule,
    PlatformModule,
    EmailTemplatesModule,
    TimeModule,
    PayrollModule,
    DocumentsModule,
    AccountModule,
    LifecycleModule,
    ExpensesModule,
    PoliciesModule,
    EngageModule,
    SpeakupModule,
    AccidentsModule,
    ContractLabourModule,
    DisputesModule,
    CasesModule,
    PerformanceModule,
    LearningModule,
    LibraryModule,
    StatutoryModule,
    RulesAdminModule,
    RequestTypesModule,
    FieldAccessModule,
    CustomObjectsModule,
    WorkflowsModule,
    WorkspaceModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: FailOpenThrottlerGuard },
    // M10 AT1 (D14): candidate contact details masked in hiring responses during a YukthiX support session.
    { provide: APP_INTERCEPTOR, useClass: SupportMaskInterceptor },
    // Answer 1050: a contained company's exports, bank-detail changes and payouts are refused at the server.
    { provide: APP_INTERCEPTOR, useClass: ContainmentInterceptor },
    // T2-G 41 (answer 2746): a switched-off module's routes answer 403; its data stays.
    { provide: APP_INTERCEPTOR, useClass: ModuleGateInterceptor },
    {
      provide: SentryReporter,
      useFactory: () => {
        const reporter = new SentryReporter('api');
        reporter.init();
        return reporter;
      },
    },
    {
      provide: APP_FILTER,
      useFactory: (adapterHost: HttpAdapterHost, systemEvents: SystemEventsService, reporter: SentryReporter) =>
        new SystemEventsExceptionFilter(adapterHost, systemEvents, 'api', reporter),
      inject: [HttpAdapterHost, SystemEventsService, SentryReporter],
    },
    // Registered AFTER SystemEventsExceptionFilter on purpose: Nest matches global filters in
    // reverse registration order, so this @Catch(HttpException) filter handles every deliberate
    // HttpException (with its real status) and the catch-all above only sees genuine crashes.
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    {
      provide: HealthService,
      useFactory: (prisma: PrismaService) => {
        // Created ONCE here, not inside checkRedis. Constructing a client per check
        // would open a new socket on every health poll -- a connection leak driven by the
        // monitor itself, at 3 monitors x every 5 minutes, forever.
        //
        // Deliberately NOT createRedisConnection() (jobs/redis-connection.ts): that factory
        // sets maxRetriesPerRequest: null for BullMQ's blocking commands, which is wrong here
        // -- it means ping() never rejects during an outage, just parks in ioredis's offline
        // queue forever. A plain client rejects instead, so a Redis outage is reported as
        // down rather than accumulating one more permanently-pending ping() per poll.
        const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379');
        // The health check reports failure through its own timeout/rejection, not through this
        // listener -- it exists only to stop ioredis printing a full stack per reconnect attempt
        // during an outage (this VM has no log rotation installed yet, so that noise fills disk).
        redis.on('error', () => {});
        return new HealthService({
          checkDb: () => prisma.$queryRaw`SELECT 1`,
          checkRedis: () => redis.ping(),
          close: () => redis.disconnect(),
        });
      },
      inject: [PrismaService],
    },
    SentryShutdownFlush,
  ],
})
export class AppModule implements NestModule {
  // Express 5 leaves req.body undefined when a request has no body; a DTO handler would then read a
  // property of undefined and answer 500. An empty object lets validation answer 400 / the handler 401.
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(emptyBodyAsObject).forRoutes('{*splat}');
    // Answer 1723: every audit row written for a request records where it came from (web, phone or the public API).
    consumer.apply(recordRequestChannel).forRoutes('{*splat}');
  }
}

export function emptyBodyAsObject(req: { body?: unknown }, _res: unknown, next: () => void): void {
  req.body ??= {};
  next();
}
