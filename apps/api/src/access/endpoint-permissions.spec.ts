import 'reflect-metadata';
import { PATH_METADATA } from '@nestjs/common/constants';
import { PERMISSIONS_ANY_KEY, PERMISSIONS_KEY } from '../rbac/permissions.decorator';
import { AccessController } from './access.controller';
import { PeopleController } from '../people/people.controller';
import { EmployeeHistoryController } from '../employee-history/employee-history.controller';
import { OrgStructureController } from '../org-structure/org-structure.controller';
import { LifecycleController } from '../lifecycle/lifecycle.controller';
import { DocumentsController } from '../documents/documents.controller';
import { ReverificationController } from '../documents/reverification.controller';
import { LettersController } from '../documents/letters/letters.controller';
import { ExitsController } from '../lifecycle/exits.controller';
import { PerformanceSetupController } from '../performance/setup.controller';
import { PerformanceGoalsController } from '../performance/goals.controller';
import { PerformanceFeedbackController } from '../performance/feedback.controller';
import { PerformanceReviewsController } from '../performance/reviews.controller';
import { PerformancePeerController } from '../performance/peer.controller';
import { PerformanceCalibrationController } from '../performance/calibration.controller';
import { PerformanceCompController } from '../performance/comp.controller';
import { PerformancePipsController } from '../performance/pips.controller';
import { PerformanceHomeController } from '../performance/home.controller';
import { PerformanceB3Controller } from '../performance/b3.controller';
import { SpecialCasesController } from '../lifecycle/special-cases.controller';
import { ExpensesController } from '../expenses/expenses.controller';
import { ExpenseClaimsController } from '../expenses/claims.controller';
import { ExpenseTripsController } from '../expenses/trips.controller';
import { ExpenseReportsController } from '../expenses/reports.controller';
import { EmployeeImportController } from '../people/employee-import.controller';
import { PeopleRegistersController } from '../lifecycle/people-registers.controller';
import { RestructureController } from '../people/restructure.controller';
import { PositionsController } from '../positions/positions.controller';
import { PersonPanelsController } from '../people/person-panels.controller';
import { BfsiController } from '../people/bfsi.controller';
import { MyPoliciesController, PoliciesAdminController } from '../policies/policies.controller';
import { SpeakupController } from '../speakup/speakup.controller';
import { AnnouncementsController, ModerationController, MyEngageController, SurveysController } from '../engage/engage.controller';
import { CasesController, EthicsController, MisconductReportsController, MyCasesController } from '../cases/cases.controller';
import { LearningController } from '../learning/learning.controller';
import { ContentTagsController } from '../learning/content-tags.controller';
import { KbShareController, PublicKbSharesController } from '../service-desk/kb-share.controller';
import { LibraryController } from '../library/library.controller';
import { ApprovalPoliciesController } from '../workflow/approval-policies.controller';
import { TimeController } from '../time/time.controller';
import { TimeOpsController } from '../time/time-ops.controller';
import { CalendarFeedController, PublicCalendarFeedController } from '../time/calendar-feed.controller';
import { CustomButtonsController } from '../custom-buttons/custom-buttons.controller';
import { PublicWebFormsController, WebFormsController, webFormTracker } from '../web-forms/web-forms.controller';
import { PublicLetterSignController } from '../documents/letters/letters.controller';
import { WEB_FORM_POST_THROTTLE } from '../rate-limit-tiers';
import { PUBLIC_API_THROTTLE, STRICT_AUTH_THROTTLE } from '../rate-limit-tiers';

// P02 YX-SEC-01: every HR endpoint declares its permission. The only exceptions are the routes open to the
// implicit grants (YX-SEC-04: the person themselves, their managers, colleagues' Public fields) and public
// reference data, listed here by name with the reason; their services decide per record (P02 §4.3).
const IMPLICIT: Record<string, string[]> = {
  PeopleController: [
    'directory', // Public fields for employees (P02 Q4); Internal per HR scope
    'orgChart', // Public fields for employees
    'team', // the manager's own team
    'reports', // HR in scope, the person, managers above
    'person', // HR in scope or the person
    'emergencyContacts', // the person, or HR with employee.profile.edit
    'customFields', // each value only where its class lets the viewer see it
    'setCustomFields', // the service checks each field's class and the editing grant
    'updateFamily', // HR with employee.profile.edit in scope (the service checks)
    'me', // one's own record
    'accessLog', // who looked at one's own data
    'myChangeForm', // one's own identity and bank change page (PPL-32)
    'myData', // one's own data as a file (PPL-33)
    'myNominee', // one's own nominee for one's data rights (PPL-33)
    'setNominee',
    'removeNominee',
    'paySplit', // the person, or employee.identity.manage in scope (PPL-46; checked by the service)
    'profile', // classes decided per record
    'reveal', // the person, or identity / Aadhaar keys in scope (checked by the service)
    'updatePersonal', // the person, or employee.profile.edit in scope
    'setAboutMe', // only the person (T2-F 87)
    'requestProfileChange', // the person, or employee.identity.manage in scope
    'profileRequests', // own requests and those in scope
    'cancelProfileChange', // the requester or the person
    'probations', // HR in scope, or the manager's team
    'activity', // anyone who may open the record; each kind of entry by its own key (checked by the service)
    'workPhone', // employee.profile.edit in scope (checked by the service)
  ],
  EmployeeHistoryController: ['list', 'asOf', 'timeline', 'serviceDates'],
  OrgStructureController: ['reference', 'modules', 'display'], // public reference data (states, regions); T2-G 41: the company's modules (the menu); T2-G 84: the company's words for terms and the reader's language
  AccessController: [],
  // PPL-34 on: the person record's panels, each with its class's key (the service checks scope per person).
  PersonPanelsController: ['myDisability', 'declareDisability', 'withdrawDisability'], // one's own disability declaration (PPL-38)
  // PPL-43: a designated person's own declaration (the service checks the designation).
  BfsiController: ['myBfsi', 'addHolding', 'removeHolding', 'addRelated', 'removeRelated', 'saveCoi', 'submitBfsi', 'myPreclearance', 'requestPreclearance', 'reportTrade'],
  // Lifecycle 6a: the services decide per joiner, checklist, task and document (self, assignee, manager, HR in scope).
  LifecycleController: ['joiningSoon', 'joiner', 'myTasks', 'firstThirtyDays', 'journey', 'complete', 'skip'],
  ReverificationController: ['forPerson'], // PPL-42: the person, HR in scope or the manager (decided by the service)
  // PPL-03: a manager's read-only view of the team's Public and Internal documents.
  // PPL-30: share links to my own issued letters and pay documents (the service refuses anyone else's).
  // Answer 3300 (10): my own private locker (the service refuses anyone else, and anyone acting for me).
  DocumentsController: ['types', 'mine', 'upload', 'file', 'forTeam', 'myShares', 'share', 'revokeShare', 'myLocker', 'addToLocker', 'lockerFile', 'removeFromLocker'],
  // Batch 6b: my letters and my acceptance; the file route decides per letter (self, or HR in scope).
  LettersController: ['mine', 'file', 'signCode', 'sign', 'certificate', 'certificates'], // 6d / PPL-31: my own certificates
  // Batches 6c / 6d: my resignation, interview, assets and clearance items, and my team's probation reviews and exits.
  // Batch 6e: VRS schemes open to me, and applying.
  SpecialCasesController: ['myVrs', 'applyVrs'],
  // M05 E1: everyone who claims reads the categories, tiers and their own limits.
  ExpensesController: ['categories', 'tiers', 'myLimits'],
  // M05 E2: the service decides per claim (claimant, approver whose turn it is, expense.claim.view in scope, finance).
  // Saved expenses (Keka ideas): the person's own only; the service matches the employee and their own draft claim.
  ExpenseClaimsController: ['home', 'list', 'create', 'get', 'rename', 'receipt', 'addLine', 'updateLine', 'removeLine', 'receiptFile', 'fxProof', 'fxProofFile', 'check', 'submit', 'withdraw', 'approveAmount', 'decide', 'myItems', 'addItem', 'removeItem', 'claimItems', 'mine', 'perDiemFromTrip', 'claimPdf', 'whatsappStatus', 'whatsappOptIn', 'addLines', 'itemize'], // mine: batch E, my own claims; 3303 (3)(10)(13), 3313 (2)(3): the service checks claimant, approver or finance, and each setting
  // E4: the traveller, the approver whose task it is and the travel desk (in scope) are decided per trip or advance.
  ExpenseTripsController: ['list', 'create', 'get', 'update', 'submit', 'cancel', 'addBooking', 'partner', 'removeBooking', 'bookingFile', 'advances', 'request', 'advance', 'amount'],
  ExpenseReportsController: [],
  // M06 PM1: performance set-up is all behind perf.setup.manage.
  PerformanceSetupController: [],
  // PRF-01: the home; each part is the viewer's own, their team's, or HR's with perf.cycle.manage (checked by the service).
  PerformanceHomeController: ['home', 'expectations'], // T2-C 68: one's own expectations, or a report's for the manager chain
  // PM2: goals are decided per goal (the owner, the manager chain, perf.goal.view in scope).
  PerformanceGoalsController: ['periods', 'list', 'alignOptions', 'get', 'create', 'update', 'submit', 'decide', 'checkIn', 'drop', 'cascade', 'teamGaps', 'remindGap', 'goalTemplates'], // batch F item 30: the manager's own team, checked in the service
  // One's own learning, the manager's team, a person's Learning tab (self, team or learning.report.view in scope).
  // G4: the report library (entries follow their area's keys) and company documents (the service decides per folder).
  LibraryController: ['reports', 'favourite', 'documents', 'file', 'schedulesList', 'schedule', 'schedulePreview', 'endSchedule'],
  // Answer 3300 (11): the company's course categories are not secret (the catalogue filter for everyone).
  // Answer 3310 (8): tag names are not secret; a tag's items are only those the caller may open (negative tests in learning e2e).
  ContentTagsController: ['list', 'of', 'items'],
  KbShareController: [], // answer 3310 (1): every route needs a writer's key (desk.kb.author or policy.manage)
  // Answer 3310 (4): my own Saved list; the service saves only what I may read (negative tests in learning e2e).
  LearningController: ['categories', 'me', 'mySkills', 'teamSkills', 'personSkills', 'assessSkill', 'decideSkill', 'addOwnSkill', 'skillEvidence', 'raiseTeamNeed', 'feedbackDue', 'react', 'checks', 'check', 'roles', 'external', 'sessionList', 'upcoming', 'sessionPage', 'nominate', 'checkinCode', 'closeCheckin', 'mark', 'checkIn', 'decline', 'enrol', 'assignPeople', 'rateCourse', 'managerRatings', 'rateAsManager', 'player', 'markDone', 'scormSave', 'itemFile', 'certificatePdf', 'team', 'person', 'saved', 'save'],
  // PM3: feedback and 1:1s are decided per item (the two people of a 1:1; giver, recipient, manager chain).
  // counts: the record's Performance tab, counts only; the service checks who may ask.
  PerformanceFeedbackController: ['list', 'give', 'withdraw', 'requests', 'request', 'decline', 'meetings', 'createMeeting', 'meeting', 'updateMeeting', 'addAgenda', 'agendaDone', 'privateNote', 'addAction', 'actionDone', 'counts', 'goalOptions', 'myNotes', 'addNote', 'editNote', 'deleteNote', 'agendaTemplates', 'addAgendaTemplate', 'updateAgendaTemplate', 'deleteAgendaTemplate', 'agendaFromTemplate'], // batch F item 32: the author alone (service and RLS)
  // PM4: reviews are decided per review (the person, the manager, the chain above, perf.review.view in scope); pdf: the same
  // view as a file (PRF-05 / PRF-06).
  PerformanceReviewsController: ['list', 'get', 'pdf', 'saveSelf', 'submitSelf', 'saveManager', 'submitManager', 'skipAgree', 'sendBack', 'acknowledge', 'disagree', 'handovers', 'saveOther', 'submitOther', 'hideKudos'],
  // PM5: nominations and answers are decided per review (the employee, the manager, an approved nominee).
  PerformancePeerController: ['nominations', 'options', 'nominate', 'send', 'approveAll', 'approve', 'decline', 'withdraw', 'tasks', 'form', 'savePeer', 'submitPeer', 'grouped'],
  // PM6: the board is open to its facilitator, HR and the managers of the people in it (decided per session).
  PerformanceCalibrationController: ['board'],
  // PM7: a manager's own team in a comp cycle, decided per cycle; my own pay band.
  PerformanceCompController: ['cycles', 'sheet', 'updateProposal', 'submit', 'myPayBand', 'decide'], // decide: the holder of an approval task of the cycle (PRF-10)
  // PM8: a plan is about one person; the person, their manager chain and HR in scope, decided per plan.
  PerformancePipsController: ['list', 'propose', 'get', 'acknowledge', 'checkin'],
  // PRF-13: the new manager's own hand-overs (or HR, checked again); PRF-15: the employee's own dispute; PRF-16: my coach
  // card and the 1:1's manager; PRF-17: the review's current manager. The service decides per record (404 otherwise).
  PerformanceB3Controller: ['handoverMine', 'handoverOptions', 'handoverDecide', 'myDispute', 'raise', 'addFile', 'addCheckinFile', 'addSelfFile', 'supportingFile', 'removeSupportingFile', 'coach', 'optOut', 'dismiss', 'agenda', 'assistant', 'draft', 'check', 'flag'],
  // People › Import, buddies, union register and succession: every route has its key.
  EmployeeImportController: [],
  PoliciesAdminController: [],
  // HLP-06: the form and one's own named report; cases: being routed to the case is the access (404 otherwise).
  SpeakupController: ['form', 'file', 'addFile', 'cases', 'caseDetail', 'teamReply', 'icCommittee', 'logAwareness', 'annualReportStep', 'annualReportPdf'], // IC routes: committee members only (404 otherwise); the report steps need the presiding officer (403)
  // HLP-07/08/09: membership of the case is the access (404 otherwise); My cases is one's own part.
  CasesController: ['list', 'detail', 'message', 'notice', 'delay', 'moreTime', 'propose', 'approve', 'sendBack', 'icReport', 'vote', 'sign', 'relief', 'reliefDone', 'recuse', 'addMember', 'upload', 'file', 'letter'],
  EthicsController: ['reports', 'severity', 'route'],
  MyCasesController: ['mine', 'one', 'message', 'reply', 'moreTime', 'upload', 'file'],
  // HLP-08 answer 55: a manager about their own reports (the reporting line is the access).
  MisconductReportsController: ['mine', 'people', 'file'],
  MyPoliciesController: ['mine', 'one', 'myFile', 'code', 'acknowledge'], // HLP-10: one's own policies (audience checked per policy)
  PeopleRegistersController: [],
  RestructureController: [],
  PositionsController: [],
  // E2: approval rules, limits, "Try it", the hiring move and notices; every route has its key (pay types also check
  // the pay approve key inside).
  ApprovalPoliciesController: [],
  // Batch G2 item 12: announcements need engage.announce; the feed is one's own (audience checked per announcement).
  AnnouncementsController: [],
  // Items 100, 73, 74, 75: my spaces, an invitation, my own team or a readable post (404 otherwise).
  MyEngageController: ['announcements', 'acknowledge', 'feed', 'spaces', 'post', 'like', 'comments', 'comment', 'reportPost', 'reportComment', 'kudosOptions', 'giveKudos', 'wall', 'vote', 'rsvp', 'ideas', 'shareIdea', 'voteAsk', 'qaSessions', 'qaSession', 'askQuestion', 'groups', 'requestGroup', 'joinGroup', 'leaveGroup', 'mySurveys', 'toTake', 'answer', 'teamSurveys', 'teamResults', 'myPlan', 'savePlan', 'celebrationsToday', 'myCelebrations', 'setMyCelebrations'],
  SurveysController: [],
  ModerationController: [],
  ExitsController: ['mine', 'myExit', 'resign', 'withdraw', 'dispute', 'myInterview', 'submitInterview', 'myAssets', 'acknowledge', 'review', 'list', 'get', 'myClearance', 'signOff', 'block', 'personAssets', 'myBookings', 'freeAssets', 'bookAsset', 'cancelMyBooking'], // IT assets answer 2715: one's own asset bookings (bookable assets only); 3308 (6) dispute: one's own HR-recorded resignation
  // Time and leave: the me/* routes are the caller's own (peers-away: only the caller's own peers, the same manager today);
  // team/*, requests/:id and people/:employeeId/* are decided per person by the service (self, the manager chain, HR in
  // scope); set-up, the balance grid and adjustments need their keys.
  TimeController: [
    'myLeave', 'myPeersAway', 'myLeaveHistory', 'preview', 'apply', 'resend', 'withdraw', 'cancel', 'cancelDays', 'extend', 'choose', 'unchoose', // my own leave
    'myAttendance', 'punch', 'askWebDevice', 'regularise', 'workFromHome', 'onDuty', 'permission', 'withdrawFix', // my own attendance
    'calendar', 'teamLeaveHome', 'teamToday', 'teamMemberSummary', // my own team (implicit manager grant; 2995 the manager chain)
    'request', // the requester, the approver whose task it is, or HR in scope
    'nudge', 'muster', 'dayCard', 'personAttendance', 'personBalances', 'ledger', // attendance or leave scope per person
  ],
  // Tier 3 item 90: one's own calendar link (the service and the owner-only RLS policy keep it to the person).
  CalendarFeedController: ['myFeed', 'makeFeed', 'turnOffFeed'],
  // Answer 3332: the buttons on a record page and a press. The service shows and runs only a button of one of the
  // caller's roles, on a record they can open, with every right the workflow needs (404 or 403 otherwise).
  CustomButtonsController: ['forRecord', 'press'],
  // Answer 3332 (2): setting up and reviewing web forms all need the settings key (none implicit).
  WebFormsController: [],
};

describe('every HR endpoint declares a permission (P02 YX-SEC-01)', () => {
  for (const controller of [WebFormsController, CustomButtonsController, PeopleController, EmployeeHistoryController, OrgStructureController, AccessController, LifecycleController, DocumentsController, ReverificationController, RestructureController, EmployeeImportController, PeopleRegistersController, LettersController, ExitsController, SpecialCasesController, ExpensesController, ExpenseClaimsController, ExpenseTripsController, ExpenseReportsController, PerformanceSetupController, PerformanceGoalsController, PerformanceFeedbackController, PerformanceReviewsController, PerformancePeerController, PerformanceCalibrationController, PerformanceCompController, PerformancePipsController, PerformanceB3Controller, PerformanceHomeController, PersonPanelsController, BfsiController, PoliciesAdminController, MyPoliciesController, SpeakupController, AnnouncementsController, MyEngageController, ModerationController, SurveysController, CasesController, EthicsController, MyCasesController, MisconductReportsController, LearningController, ContentTagsController, KbShareController, LibraryController, PositionsController, ApprovalPoliciesController, TimeController, CalendarFeedController]) {
    it(`${controller.name}`, () => {
      const proto = controller.prototype as unknown as Record<string, unknown>;
      const handlers = Object.getOwnPropertyNames(proto).filter((m) => m !== 'constructor' && typeof proto[m] === 'function' && Reflect.getMetadata(PATH_METADATA, proto[m] as object) !== undefined);
      expect(handlers.length).toBeGreaterThan(0);
      const undeclared = handlers.filter((m) => !Reflect.getMetadata(PERMISSIONS_KEY, proto[m] as object)?.length && !Reflect.getMetadata(PERMISSIONS_ANY_KEY, proto[m] as object)?.length);
      expect(undeclared.sort()).toEqual([...IMPLICIT[controller.name]].sort());
    });
  }
});

describe('time and leave keys (T2-A)', () => {
  const keys = (m: string) => Reflect.getMetadata(PERMISSIONS_KEY, (TimeController.prototype as unknown as Record<string, object>)[m]);
  it('adding a starter leave type needs leave.settings.manage', () => {
    expect(keys('addStarter')).toEqual(['leave.settings.manage']);
    expect(Reflect.getMetadata(PATH_METADATA, (TimeController.prototype as unknown as Record<string, object>).addStarter)).toBe('setup/types/starter/:key');
  });
  it("peers away is the caller's own (no key; the service reads only the caller's peers)", () => {
    expect(keys('myPeersAway')).toBeUndefined();
    expect(Reflect.getMetadata(PATH_METADATA, (TimeController.prototype as unknown as Record<string, object>).myPeersAway)).toBe('me/peers-away');
  });
});

describe('timesheet routes (T2-D)', () => {
  it("my projects are the caller's own (no key; the service reads only the caller's allocations and weeks)", () => {
    const m = (TimeOpsController.prototype as unknown as Record<string, object>).myProjects;
    expect(Reflect.getMetadata(PERMISSIONS_KEY, m)).toBeUndefined();
    expect(Reflect.getMetadata(PATH_METADATA, m)).toBe('me/timesheet/projects');
  });
  it("tier 3 (88, 89, 94): insights and my week's files are the caller's own; a week's approver is checked by the service", () => {
    const proto = TimeOpsController.prototype as unknown as Record<string, object>;
    const paths: Record<string, string> = { myInsights: 'me/insights', addSheetFile: 'me/timesheet/:id/files', removeSheetFile: 'me/timesheet/:id/files/:fileId', mySheetFile: 'me/timesheet/:id/files/:fileId', approverSheetFile: 'timesheets/:id/files/:fileId', approverSheetFiles: 'timesheets/:id/files' };
    for (const [m, path] of Object.entries(paths)) {
      expect(Reflect.getMetadata(PERMISSIONS_KEY, proto[m])).toBeUndefined();
      expect(Reflect.getMetadata(PATH_METADATA, proto[m])).toBe(path);
    }
  });
});

describe('calendar feed (tier 3 item 90)', () => {
  const proto = PublicCalendarFeedController.prototype as unknown as Record<string, object>;
  it('the public feed has no guard and no key, only its rate limit (the secret in the link is the key)', () => {
    expect(Reflect.getMetadata('__guards__', PublicCalendarFeedController)).toBeUndefined();
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto.feed)).toBeUndefined();
    expect(Reflect.getMetadata(PATH_METADATA, PublicCalendarFeedController)).toBe('calendar-feed');
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.feed)).toBe(PUBLIC_API_THROTTLE.default.limit);
  });
  it("one's own link needs a signed-in session (JWT and permissions guards)", () => {
    expect((Reflect.getMetadata('__guards__', CalendarFeedController) as unknown[]).length).toBe(2);
  });
});

describe('extra signers of a letter (answer 3327)', () => {
  const proto = PublicLetterSignController.prototype as unknown as Record<string, object>;
  it('the signing link has no sign-in and no key (the secret in the link is the key), only its rate limits', () => {
    expect(Reflect.getMetadata('__guards__', PublicLetterSignController)).toBeUndefined();
    expect(Reflect.getMetadata(PATH_METADATA, PublicLetterSignController)).toBe('public/letters/sign');
    for (const m of ['view', 'file', 'code', 'sign', 'decline']) {
      expect(Reflect.getMetadata(PERMISSIONS_KEY, proto[m])).toBeUndefined();
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto[m])).toBeDefined();
    }
    for (const m of ['code', 'sign', 'decline']) expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto[m])).toBe(STRICT_AUTH_THROTTLE.default.limit);
  });
  it("HR's letter changes need letter.issue; template signers need letter.template.manage", () => {
    const keys = (m: string) => Reflect.getMetadata(PERMISSIONS_KEY, (LettersController.prototype as unknown as Record<string, object>)[m]);
    for (const m of ['recall', 'extend', 'paperCopy']) expect(keys(m)).toEqual(['letter.issue']);
    expect(keys('cosignerRoles')).toEqual(['letter.template.manage']);
  });
});

describe('outside links to an article or policy (answer 3310 (1))', () => {
  const proto = PublicKbSharesController.prototype as unknown as Record<string, object>;
  it('the outsider side has no sign-in and no key (the link secret plus password or code is the key), only rate limits', () => {
    expect(Reflect.getMetadata('__guards__', PublicKbSharesController)).toBeUndefined();
    expect(Reflect.getMetadata(PATH_METADATA, PublicKbSharesController)).toBe('public/kb-shares');
    for (const m of ['gate', 'code', 'open']) {
      expect(Reflect.getMetadata(PERMISSIONS_KEY, proto[m])).toBeUndefined();
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto[m])).toBeDefined();
    }
  });
});

describe('web forms (answer 3332 part 2)', () => {
  const proto = PublicWebFormsController.prototype as unknown as Record<string, object>;
  it('the public form has no sign-in and no key, only its rate limits (per form and IP, and the app-wide IP limit)', () => {
    const guards = Reflect.getMetadata('__guards__', PublicWebFormsController) as { name: string }[];
    expect(guards.map((g) => g.name)).toEqual(['WebFormThrottlerGuard']);
    expect(Reflect.getMetadata(PATH_METADATA, PublicWebFormsController)).toBe('public/web-forms');
    for (const m of ['show', 'submit']) expect(Reflect.getMetadata(PERMISSIONS_KEY, proto[m])).toBeUndefined();
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.show)).toBe(PUBLIC_API_THROTTLE.default.limit);
    expect(Reflect.getMetadata('THROTTLER:LIMITdefault', proto.submit)).toBe(WEB_FORM_POST_THROTTLE.default.limit);
  });
  it('the budget is per form and caller IP: another IP or another form has its own', () => {
    const a = webFormTracker({ ip: '1.1.1.1', params: { token: 'T1' } });
    expect(a).toBe('web-form:T1:1.1.1.1');
    expect(webFormTracker({ ip: '2.2.2.2', params: { token: 'T1' } })).not.toBe(a);
    expect(webFormTracker({ ip: '1.1.1.1', params: { token: 'T2' } })).not.toBe(a);
  });
  it('setting up and reviewing need a signed-in session with the settings key', () => {
    expect((Reflect.getMetadata('__guards__', WebFormsController) as unknown[]).length).toBe(2);
    const admin = WebFormsController.prototype as unknown as Record<string, object>;
    for (const m of ['list', 'create', 'update', 'entries', 'entry', 'file', 'accept', 'reject']) expect(Reflect.getMetadata(PERMISSIONS_KEY, admin[m])).toEqual(['org.settings.manage']);
  });
});
