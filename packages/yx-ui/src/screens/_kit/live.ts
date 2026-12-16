// Designed screens made live (design audit): the app frame and Home (steps 0 and 1), People › Directory (step 2).
export { DesktopFrame, SCREEN_RAIL, type AreaId, type DesktopFrameProps, type LiveFrame, type PanelItem, type PanelSection } from './frames';
export { DirectoryPhone, DirectoryScreen, type DirectoryMe, type DirectorySavedView, type DirectoryViewState, type LiveDirectory, type WorkforceFilter } from '../people/directory';
export type { WorkforceRow } from '../people/people-data';
export { PALETTE_PLACEHOLDER, RoleHomeScreen, type HomeLayout, type LiveHome, type RoleHomeScreenProps, layoutIds, nextLayout } from '../platform-a/shell-home';
// The Home panel's pages (design audit step 2): notifications, search, my requests, delegation, notification preferences.
export { NotificationsInboxScreen, ApprovalsInboxPhone, MyRequestsPhone, MyRequestsScreen, DelegationPhone, DelegationScreen, type LiveMyRequestsPhone, ApprovalsInboxScreen, RequestSheetScreen, type RequestTypeId, type LiveInbox, type LiveMyRequests, type LiveDelegation, type LiveApprovals, type NotificationsInboxProps } from '../platform-a/inbox';
export type { ApprovalRow } from '../platform-a/platform-data';
export type { ApprovalStep } from '../../components/timeline';
export { SearchResultsScreen, type LiveSearchResults, type SearchHit } from '../platform-a/shell-home';
export { NotificationPreferencesScreen, type DigestMode, type NotificationPreference, type NotificationPreferencesProps, type PushPreferences } from '../platform-a/preferences';
export type { MyRequest, NotifCategory, PlatformNotification } from '../platform-a/platform-data';
// People › person record (design audit step 3): PPL-03 with the live record.
// PPL-36 / PPL-37: possible same person, merge and unmerge.
export { MergeReview, SamePersonQueue, type LiveMerge, type LiveSamePerson, type LiveUnmerge, type MergeKeep, type SamePersonRow } from '../people/relations';
// PPL-44: trading pre-clearance (the person's own, and the compliance officer's decisions).
export { PreclearancePhone, PreclearanceQueue, TradingPreclearance, type LivePreclearance, type LivePreclearanceQueue, type PreclearanceInput, type PreclearanceItem, type PreclearanceRules, type TradingWindow, type TradingWindowInput } from '../people/selfservice';
// PPL-43: BFSI annual declarations and the compliance officer's register.
export { BfsiComplianceList, BfsiDeclarations, BfsiPhone, CodeOfConductSignOff, type ConductPolicy, type LiveConduct, type BfsiHolding, type BfsiRelated, type LiveBfsi, type LiveBfsiRegister } from '../people/selfservice';
// PPL-38: the disability declaration (the person's own, and the HR diversity role's list).
export { DeclarationsSwitch, DisabilityDeclaration, DisabilityPhone, type DeclarationsPage, type DisabilityInput, type LiveDisability, type LiveDisabilityList } from '../people/selfservice';
export { CalendarLinkScreen, type LiveCalendarLink } from '../people/calendar-link';
// PPL-46: the salary account abroad (HR's page and the person's own).
export { InternationalBankPhone, InternationalBankTab, type LiveIntlBank, type LiveSplit, type SplitLineInput } from '../people/record';
export { PersonWorkspace, type LiveRecord, type LiveRecordPay, type RecordAsset, type RecordDoc, type RecordSeat, type RecordEvent, type RecordFact, type RecordLearning, type RecordPerformance, type RecordRole, type RecordTab } from '../people/record';
export type { FieldRow, JobChange } from '../people/people-data';
export { CustomFieldsDrawer, EmployeeFieldsScreen, CLASS_LABEL as CUSTOM_CLASS_LABEL, customValueText, type DataClass, type EmployeeFieldDef, type EmployeeFieldsScreenProps, type FieldEntity, type RecordCustomField } from '../people/custom-fields';
export type { CustomField as RecordCustomRow } from '../people/record';
export { ContactsDrawer, FamilyDrawer, type EmergencyContact, type FamilyMember, type Nomination, type RecordFamily } from '../people/family';
// PPL-02 Org chart and PPL-08 My team with live data.
export { OrgChartScreen, type LiveOrgChart } from '../people/directory';
export { TeamPage, type LiveTeam, type TeamMember as TeamPageMember } from '../people/directory';
export { TeamMemberDrawer, type LiveTeamMemberDrawer } from '../people/team-member-drawer';
// PPL-08 "Request a hire": the designed HIR-02 requisition sheet.
export { RequisitionSheet, type LiveRequisitionSheet } from '../hiring/hiring-plan';
// HIR-03 Jobs list and job workspace, HIR-24 job pay range (the designed screens with `live`).
export { CreateJobSheet, JobPayRangePanel, JobsScreen, JobWorkspaceScreen, type CreateJobChoices, type LiveJobRow, type LiveJobs, type LiveJobWorkspace, type LivePayRange, type LivePosting, type NewJob, type PayPeriod, type PayRangeInput } from '../hiring/hiring-plan';
export type { Job as HiringJobRow } from '../hiring/hiring-data';
export type { PayLaw } from '../hiring/hiring-logic';
export type { PlanLine } from '../hiring/hiring-logic';
// Onboarding (PPL-11 to PPL-17, PPL-41) with live data.
export { OnboardingBoard, joinerCard, type JoinerCard, type LiveBoard } from '../people/onboarding';
export type { KanbanColumn } from '../../components/kanban';
export { ReadyToOnboardQueue, type LiveReady, type ReadyRow } from '../people/onboarding';
export { PreboardingBatches, type BatchRow, type LiveBatches } from '../people/onboarding';
export { ProbationQueue, type LiveProbation, type ProbRow, type ProbationDraft, type ProbationOutcome } from '../people/onboarding';
export { JourneyRecord, type LiveJourney } from '../people/onboarding';
export { LifeEventsList, MyChecklistTasks } from '../people/checklists';
export { BulkChangesWizard, ChangeActionSheet, ChangeActionDrawer, ScheduledChangesScreen, type LiveChangeAction, type LiveScheduled, type Sched as ScheduledRow } from '../people/changes';
export type { IncrementInput, IncrementResult, LiveIncrement } from '../people/increment';
export { ExitCasesList, type ExitRow as ExitListRow, type LiveExits } from '../people/exits';
export { ExitCaseWorkspace } from '../people/exits';
export { ResignationPhone, ResignationSheet, type LiveResignation } from '../people/exits';
export { ExitInterview, ExitInterviewPhone, type LiveExitInterview } from '../people/exits';
export { DeathInServiceFlow, type LiveDeath } from '../people/exits';
export { ProfileChangePhone, ProfileChangeRequest, type LiveProfileChange } from '../people/selfservice';
export { MyDataScreen, MyDataRequestsPhone, WhoAccessedPhone, type LiveWhoAccessed, type CorrectionInput, type LiveMyData, type LiveMyDataRequests, type NomineeInput, type PrivacyNominee } from '../people/selfservice';
export { ClearancePhone, ClearanceSignoffs, type LiveClearance } from '../people/exits';
export { AbscondingTimeline, type LiveAbsconding } from '../people/exits';
// PPL-22 F&F calculator with the live settlements (Payroll › Full and final).
export { FnfCalculator, type LiveFnf } from '../people/exits';
export { VrsScheme, type LiveVrs } from '../people/relations';
export { ReverificationCycles, type ReverifData, type ReverifRow, type ReverifRule, type ReverifRuleInput } from '../people/reverification';
export { UpcomingExits } from '../people/upcoming';
// PPL-50 Team pay access: the manager's request (from the Pay tab) and HR's two approvals.
export { PAY_ACCESS_DAYS, PayAccessDialog, PayAccessNote, PayAccessRequests, type PayAccessAskInput, type PayAccessDecision, type PayAccessRow } from '../people/pay-access';
export { DocumentVerificationQueue, type LiveDocQueue } from '../people/documents';
export { BulkLetterWizard, IssuedLettersRegister, type LiveBulkLetters, type LiveLetters } from '../people/documents';
export { LetterTemplatesList, type LiveLetterTemplates, type TemplateSpec } from '../people/documents';
export { LetterCosignScreen, type CosignView, type LetterCosignProps } from '../people/letter-cosign';
// PPL-30 Me › Documents and letters: uploads, letters and pay documents in one list, with expiring share links.
export { MyDocuments, MyDocumentsPhone, type LiveMyDocuments, type MyDocSource, type MyLetter, type MyPayDocument } from '../people/documents';
// PPL-31 Me › Request a certificate: the kinds the company switched on, made at once or sent to HR.
export { CertificateRequest, CertificateRequestPhone, type LiveCertificateRequest, type MyCertificateKind } from '../people/documents';
export { AssetRegister, type Asset as AssetListRow, type LiveAssets } from '../people/assets';
export { AssetPageScreen, type AssetPageData, type AssetDetailsInput, type LiveAssetPage } from '../people/asset-page';
// IT assets part 3 (answer 2716): the IT and Admin supplier list.
export { AssetSuppliersScreen, type LiveSuppliers, type SupplierInput, type SupplierRow } from '../people/asset-suppliers';
// Answer 2717: asset contracts.
export { AssetContractsScreen, type ContractInput, type ContractRow, type LiveContracts } from '../people/asset-contracts';
// Answer 2718: software licences and their seats.
export { AssetLicencesScreen, type LicenceInput, type LicenceRow, type LiveLicences, type SeatTarget } from '../people/asset-licences';
// Answer 2715: asset bookings (mine, and IT's list).
export { AssetBookingsScreen, MyAssetBookingsScreen, type BookingInput, type FreeAssets, type ItBookingRow, type LiveItBookings, type LiveMyBookings, type MyBookingRow, type TakeBackInput } from '../people/asset-bookings';
// IT assets part 1 (answer 2712): Settings 2.8 Assets, the company's asset categories.
export { ExitInterviewFormDrawer, exitInterviewFormPage, EXIT_INTERVIEW_FORM_KEY, type ExitInterviewForms, type ExitInterviewFormInput } from '../settings/exit-interview-form-live';
export { AssetCategoryDrawer, assetSettingsPage, type AssetCategoryInput, type AssetCategoryRow } from '../settings/asset-settings-live';
// People › Import (PPL-07), Buddies (PPL-41), Succession (PPL-26) and Union register (PPL-39) with live data.
export { EmployeeImportWizard } from '../people/changes';
export type { ImportDraftState, ImportDraftSummary, ImportFile, ImportInput, ImportResult, LiveImport } from '../people/import';
export { BuddyPanel, type LiveBuddies } from '../people/onboarding';
export { SuccessionScreen, type LiveSuccession } from '../people/assets';
export { UnionRegister, type LiveUnionRegister } from '../people/relations';
// People › Restructure (PPL-09): the wizard, the record with approval and results, and the PPL-10 checklist.
export { RestructureWizard } from '../people/changes';
export { MassUpdateDrawer, PositionRecordScreen, PositionsScreen, PositionsSwitchOnScreen, SeatChangeDrawer, seatStatusBadge, type SeatChangeInput, type SeatList, type SeatOptions, type SeatRecord, type SeatRow, type SeatValues, type SwitchOnData } from '../people/positions';
export { FinishedRestructuresScreen, RestructureRecord, type ContinuityItemData, type FinishedRestructure, type LiveRestructure, type RestructureDraftState, type RestructureInput, type RestructurePreview, type RestructureRecordData, type RestructureSetup, type RestructureSummary } from '../people/restructure';
export { AboutMeDialog, ClearAboutMeDialog, PersonTagsDialog, AskDocumentDialog, SendBackDialog, UploadForPersonDialog, WorkPhoneDialog, workPhoneOk, SignInMobileDialog, SignInMobileValue, type SignInMobileState, type AskableType } from '../people/record-dialogs';
export { DispatchProofDialog, StartAbscondingDialog, StopAbscondingDialog } from '../people/exits';
export { SetupHubScreen, type LiveSetupHub, type ModuleCard, type SetupHubProps } from '../platform-a/setup-admin';
export { QuickStartPanel, quickStartLanes, type LiveQuickStart } from '../platform-b/growth-screens';
export { SwitchOnScreen, type LiveSwitchOn } from '../platform-b/growth-screens';
export { FeatureRequestsScreen, type LiveFeatureRequests } from '../platform-b/growth-screens';
export { DevelopersScreen, IntegrationsScreen, type LiveConnectKind, type LiveDevelopers, type LiveIntegrations } from '../platform-a/integrations';
export { AiBuildPanelScreen, RunDetailScreen, RunLogScreen, TemplateGalleryScreen, WorkflowStudioScreen, WorkflowVersionsScreen, type LiveRunDetail, type LiveRunLog, type LiveRunRow } from '../platform-b/studio-screens';
export { LiveWorkflowsScreen, type LiveTemplates, type LiveWorkflowStudio, type LiveWorkflowVersions, type LiveWorkflows, type WorkflowDryRun, type WorkflowRecord, type WorkflowRow, type WorkflowRecordType } from '../platform-b/workflows-live';
export type { FlowLayout, ServerDefinition } from '../../lib/workflow-flow';
// Answer 3332: custom buttons (Settings › Custom buttons, and the bar on record pages).
export { CustomButtonBar, CustomButtonsScreen, type CustomButton, type CustomButtonInput, type CustomButtonsProps, type RecordButton } from '../platform-b/custom-buttons-screens';
// Answer 3332 (2): web forms (Settings › Web forms with the review list, and the public form page).
export { PublicWebFormScreen, WebFormsScreen, embedSnippet, type PublicWebForm, type PublicWebFormSend, type WebFormEntryDetail, type WebFormEntryRow, type WebFormInput, type WebFormRow, type WebFormTarget, type WebFormsProps } from '../platform-b/web-forms-screens';
export { AccessStatePhone, AccessStateScreen, type LiveAccessState } from '../platform-a/shell-home';
export { ModulesScreen, type LiveModules, type ModuleRow, type ModulesChange, type ModulesScreenProps } from '../platform-a/modules';
// Learning (the core): My learning and catalogue, the player, courses and the builder, assignment rules, compliance, the team.
export { MyLearningScreen, CoursePlayerScreen, type Course as LearningCourse } from '../growth/learn-me';
export { CourseBuilderScreen, AssignmentRulesScreen, ComplianceDashboardScreen, SessionsScreen, TrainerQrScreen } from '../growth/learn-admin';
// Answer 3310 (9): one course's report (the builder's Report tab).
export { CourseReportPanel, type CourseReport } from '../growth/learn-course-report';
export {
  CoursesListScreen,
  TeamLearningScreen,
  fromConditions,
  type CourseDetails,
  type CourseRow,
  type BuilderLiveItem,
  type LiveBuilder,
  type LiveCertificate,
  type LiveCompliance,
  type LiveComplianceData,
  type LiveCourses,
  type LiveEnrolment,
  type LiveExternal,
  type ExternalInput,
  type LiveMyLearning,
  type LivePlayer,
  type LivePlayerItem,
  type LiveRule,
  type LivePlan,
  type PlanInput as LearningPlanInput,
  type LiveRules,
  type LiveTeamLearning,
  type RuleInput as LearningRuleInput,
  type TeamLearningData,
} from '../growth/learn-live';
// Learning sessions (LRN-04, 05, 06).
export {
  LiveSessionsScreen,
  LiveSessionPageScreen,
  LiveTrainerQrScreen,
  CheckInScreen,
  type LiveSessions,
  type LiveSessionRow,
  type LiveTrainerRow,
  type LiveSessionPage,
  type LiveSessionPageData,
  type LiveTrainerQr,
  type ScheduleInput,
  type TrainerInput,
  type SessionOption,
} from '../growth/learn-sessions-live';
// LRN-12: a session's rating and the manager's training check (ported onto the sessions above).
export { TrainingFeedbackScreen } from '../growth/learn-me';
export type { LiveFeedback } from '../growth/learn-feedback-live';
// Answer 3310 (4): Learning › Saved and the Save toggle.
export { SavedScreen, SaveToggle, type LiveSaved, type SavedItem, type SavedKind } from '../growth/learn-saved-live';
// Answer 3310 (8): shared tags (Learning › Tags and the tags editor).
export { TagsScreen, TagsEditor, type LiveTags, type LiveTagsPage, type CompanyTag, type TaggedItem, type TagKind } from '../growth/content-tags-live';
// G3d: skills (LRN-09, 10, 15), training needs and budgets (LRN-11), and the committees' counts (answer 2620).
export { SkillsProfileScreen, SkillSuggestionsScreen } from '../growth/learn-me';
export { TeamSkillsMatrixScreen, TrainingNeedsScreen } from '../growth/learn-admin';
export type { LiveNeedRow, LiveSkillProfileData, LiveSkillSuggestions, LiveSkillsProfile, LiveTeamSkills, LiveTeamSkillsData, LiveTrainingNeeds, NeedInput, PoshCounts } from '../growth/learn-skills-live';
// G4: the report library (ANL-06) and company documents (PPL-51).
export { ReportLibraryScreen } from '../proctoring/analytics';
export { MetricExplorerScreen } from '../proctoring/analytics';
export { type AttritionSplit, type AttritionView, type LiveAttrition } from '../proctoring/attrition-live';
export { type LiveMetrics, type MetricCatalogue, type MetricInfo, type MetricSeriesView } from '../proctoring/metric-explorer-live';
// Answer 3336: Analytics home (ANL-01), dashboards (ANL-03) and Ask (ANL-09).
export { AnalyticsHomeScreen, AskAnalyticsScreen, DashboardBuilderScreen } from '../proctoring/analytics';
export type { AskAnswer, AskTurn, LiveAskAnalytics } from '../proctoring/ask-analytics-live';
export { PERIOD_LABEL as DASH_PERIOD_LABEL, type DashCard, type DashChart, type DashPeriod, type DashSeries, type DashShare, type DashWidgetQuery, type LiveAnalyticsHome, type LiveDashWidget, type LiveDashboardBuilder } from '../proctoring/dashboards-live';
// Report builder part 4 (ANL-07): the live metric catalogue and calculated metrics.
export { MetricCatalogueScreen } from '../proctoring/analytics';
export { type LiveMetricCatalogue, type MetricCatalogueView, type CatalogueMetric, type MetricDraftInput, type MetricPreview } from '../proctoring/metric-catalogue-live';
export type { LiveReportLibrary, LiveReportRow } from '../proctoring/report-library-live';
// Report builder part 2 (ANL-05): built reports.
export { ReportBuilderScreen } from '../proctoring/analytics';
export { startPlan, type LiveReportBuilder, type ReportCatalogue, type ReportPlanView, type ReportResult, type SavedReportInfo } from '../proctoring/report-builder-live';
export { CompanyDocumentsScreen } from '../people/company-docs';
export type { CompanyDocRow, CompanyDocsData, LiveCompanyDocs, UploadInput } from '../people/company-docs';
// G4 (2690-2692): scheduled report emails and the export log (ANL-08).
export { SchedulesScreen } from '../proctoring/analytics';
// Answers 3316 (1), 3317 (4): metric alerts.
export { LiveMetricAlertsScreen, type AlertDay, type LiveMetricAlerts, type MetricAlertInput, type MetricAlertRow } from '../proctoring/metric-alerts-live';
export type { LiveExportRow, LiveImportRow, LiveReportSchedules, LiveScheduleRow, ScheduleFrequency } from '../proctoring/report-schedules-live';
// T2-E 51 (answer 2874): Home cards for a window that is closing.
export { HomeReminderCards, dismissedToday, dismissForToday, type HomeReminder } from '../platform-a/home-reminders';
// T2-F 82 (answer 2887): the stub an in-app moved page shows for 6 months.
export { AccessDeniedState, AvailabilityState, MovedPageState, NotFoundState } from '../settings/help';
// T2-H (answer 2741): the designed phone screens, live at phone width (the tab landings, Home, search, settings).
export { MobileAnnouncementScreen, MobileExpensesScreen, MobileFirstRunScreen, type LiveFirstRun, type LiveDeviceLink, type DeviceLinkState, MobileAppLockScreen, type LiveAppLock, MobileOfflineCheckInScreen, type QueuedPunch, MobileThisPhoneScreen, type LiveThisPhone, type LiveMobileAnnouncement, type LiveMobileExpenses, MobileHomeScreen, MobileKudosScreen, MobilePayTabScreen, MobileTimeTabScreen, type LiveMobileHome, type LiveMobilePay, type LiveMobileTime, MobileTeamMemberScreen, type LiveMobileTeamMember, type TeamMemberSummary, MobileTodosScreen, type LiveMobileTodos } from '../settings/mobile-home';
export { MobileHelpTicketsScreen, MobilePolicyAckScreen, MobileProfileScreen, type LiveMobileProfile, type LiveMobileHelp, MobileMeTabScreen, MobileMoreScreen, MobilePrivacyScreen, type LiveMobilePrivacy, MobileMyExitScreen, type LiveMobileMyExit, type MyExitSummary, MobilePresenceConsentScreen, type LiveMobilePresenceConsent, MobileVisitorsScreen, MobileProbationReviewScreen, type LiveMobileProbation, MobileLearningScreen, type LiveMobileLearning, MobileRequestTypePickerScreen, MobileRequestsTabScreen, MobileSettingsScreen, type LiveRequestTypePicker, type LiveMobileMe, type LiveMobileMore, type LiveMobileRequests, type LiveMobileSettings, MobileGrowthScreen, type LiveMobileGrowth } from '../settings/mobile-me';
export { MobileSearchScreen, type LiveMobileSearch } from '../platform-a/shell-home';
// Platform tools group 3 (rules, validation, lookups and "why"): the designed screens with `live`.
export { AutomationsScreen, AutomationDetailScreen, LookupTablesScreen, ValidationRulesScreen, ValidationRuleDrawer, WhyPanelDrawer, type LiveWhy, ImpactPreviewDrawer, NoticeOfChangePanel, type LiveImpact, type LiveNotice } from '../platform-b/rules-screens';
export type { AutomationRow, AutomationRecord, AutomationDryRun, LiveAutomations, LiveAutomationDetail } from '../platform-b/automations-live';
export type { LookupTableRow, LookupTableRecord, LiveLookupTables, LiveLookupTable, ValidationRuleRow, ValidationRuleRecord, ValidationRuleInput, LiveValidationRules } from '../platform-b/lookups-validation-live';
// Platform tools group 1 (request types and custom forms): the designed screens with `live`.
export { RequestTypesScreen, RequestTypeBuilderScreen, ObjectBuilderScreen, CustomObjectScreen, CustomObjectPhone, LayoutBuilderScreen, PackagesScreen } from '../platform-a/custom';
export type { RecordImportResult, LayoutPreview, LiveLayoutBuilder, LiveLayoutSection, LiveObjectBuilder, LiveObjectRecords, LiveObjectRecord, LiveObjectField, ObjectDraft, ObjectFieldDraft, ObjectScopeModel } from '../platform-a/custom-objects-live';
export type { LivePackages, LivePackage } from '../platform-a/packages-live';
export type { RequestTypeRow, RequestTypeRecord, RequestTypeDraft, LiveRequestTypes, LiveRequestType } from '../platform-a/request-types-live';
export { RequestSheetPhone } from '../platform-a/inbox';
export { LiveCustomRequestRecordView, type CustomRequestForm, type CustomRequestRecord, type LiveCustomRequest, type LiveCustomRequestRecord } from '../platform-a/custom-request-live';
// 3044 (PLT-31): the Time & Leave policies page, live.
export { PoliciesPageScreen } from '../platform-a/governance';
// DSAR part 1 (PLT-27): the data request list and record, live.
export { DsarScreen } from '../platform-a/governance';
export type { LiveDsar, LiveDsarRecord, LiveDsarRow, LiveDsarInput } from '../platform-a/dsar-live';
export { policyPoints, type LivePolicyPoints, type PolicyPointRow, type PolicyPointsInput } from '../platform-a/policy-points-live';
export { JobsErrorsScreen } from '../platform-b/growth-screens';
export type { LiveErrorRow, LiveJobsErrors } from '../platform-b/jobs-live';
export type { LiveAiBuild } from '../platform-b/ai-build-live';
// Answer 3310 (1): outside links to an article or policy, and the outsider's page.
export { OutsideShareCard, SharedItemScreen } from '../ops/kb-outside-share';
export type { LiveOutsideShare, OutsideLink, ShareGateView, SharedItem, SharedItemProps } from '../ops/kb-outside-share';
