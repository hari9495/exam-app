export type NotificationGroup = 'mentions' | 'assignments' | 'approvals' | 'reminders';
/**
 * YX-NTF-05: `mandatory` kinds can't be switched off by the person (email and push go regardless of their choices).
 * YX-NTF-06: `urgent` kinds go at once and ignore quiet hours (APX-A "U"). OTP codes never go through here.
 */
export interface NotificationTypeDef { type: string; group: NotificationGroup; label: string; mandatory?: true; urgent?: true; }

export const NOTIFICATION_TYPES: NotificationTypeDef[] = [
  { type: 'mention', group: 'mentions', label: 'You are @mentioned in feedback' },
  { type: 'assigned', group: 'assignments', label: 'A candidate is assigned to you' },
  { type: 'approval.requested', group: 'approvals', label: 'A request needs your approval' },
  { type: 'approval.approved', group: 'approvals', label: 'Your submission was approved' },
  { type: 'approval.rejected', group: 'approvals', label: 'Your submission was rejected' },
  { type: 'approval.step_skipped', group: 'approvals', label: 'An approval step was skipped' },
  { type: 'approval.cancelled', group: 'approvals', label: 'An approval request was cancelled' },
  { type: 'reminder.pending_grading', group: 'reminders', label: 'An attempt is waiting for your grading' },
  { type: 'reminder.stale_invitation', group: 'reminders', label: 'An invited candidate has not started' },
  { type: 'reminder.offer_expiring', group: 'reminders', label: 'An offer you sent is about to expire' },
  { type: 'reminder.interview_upcoming', group: 'reminders', label: 'You have an interview coming up' },
  { type: 'reminder.feedback_owed', group: 'reminders', label: 'You still owe interview feedback' },
  // Console C-2 (answer 1048): a message from YukthiX staff to the company's System Admins.
  { type: 'yukthix.admin_message', group: 'reminders', label: 'A message from YukthiX to your System Admins' },
  // M14 §11.2 Service Desk (3b-1).
  { type: 'helpdesk.note.mention', group: 'mentions', label: 'You are mentioned in a ticket note' },
  // Answer 3328: an @mention in any rich text box (descriptions, notes, comments).
  { type: 'text.mention', group: 'mentions', label: 'You are @mentioned in a note or description' },
  { type: 'helpdesk.ticket.assigned', group: 'assignments', label: 'A ticket is assigned to you' },
  { type: 'helpdesk.seat.granted', group: 'assignments', label: 'Someone was given a seat on a desk' },
  { type: 'helpdesk.ticket.sla_warning', group: 'reminders', label: 'A ticket is close to missing a response target' },
  { type: 'helpdesk.ticket.sla_breached', group: 'reminders', label: 'A ticket missed a response target' },
  { type: 'helpdesk.reminder.due', group: 'reminders', label: 'A desk reminder you set is due' },
  { type: 'helpdesk.email.held', group: 'reminders', label: 'An email to your desk is held for a check' },
  { type: 'helpdesk.plan.used_up', group: 'reminders', label: 'A customer has used up their support plan' },
  // Batch 4 (SD-1.24 … SD-1.30).
  { type: 'helpdesk.kb.outdated', group: 'reminders', label: 'An article you own was flagged out of date' },
  { type: 'helpdesk.kb.review_due', group: 'reminders', label: 'An article you own is due for review' },
  { type: 'helpdesk.kb.updated', group: 'reminders', label: 'An article you follow has a new version' },
  { type: 'helpdesk.rating.low', group: 'reminders', label: 'A requester gave a low rating' },
  { type: 'helpdesk.nps.detractor', group: 'reminders', label: 'A customer gave a low NPS score' },
  { type: 'helpdesk.backlog.alert', group: 'reminders', label: 'A desk queue is above its alert line' },
  // Answer 1913.
  { type: 'helpdesk.recurring.paused', group: 'reminders', label: 'A recurring schedule of your desk paused (retired equipment, or a standard change no longer pre-approved)' },
  // Answer 1894.
  { type: 'helpdesk.app.owner_left', group: 'reminders', label: "An application's owner has left or was deactivated" },
  { type: 'helpdesk.privacy.request', group: 'approvals', label: 'A privacy request about desk data is waiting' },
  // HLP-10 / HLP-11 company policies.
  // Batch G2 item 12: an announcement for you, and the day-2 / day-5 reminder to acknowledge it.
  { type: 'engage.announcement.published', group: 'mentions', label: 'A company announcement is for you' },
  { type: 'engage.survey.open', group: 'reminders', label: 'A survey is open for you' },
  { type: 'engage.survey.reminder', group: 'reminders', label: 'A survey you have not answered closes soon' },
  { type: 'engage.kudos.received', group: 'mentions', label: 'A colleague thanked you with kudos' },
  { type: 'engage.moderation.outcome', group: 'mentions', label: 'A moderator approved, hid or removed your post, or wrote to you' },
  { type: 'engage.group.decided', group: 'assignments', label: 'HR decided on the interest group you asked for' },
  { type: 'engage.ask.replied', group: 'assignments', label: 'HR replied to your idea or question' },
  { type: 'engage.event.reminder', group: 'reminders', label: 'An event you replied to is tomorrow' },
  { type: 'engage.announcement.reminder', group: 'reminders', label: 'An announcement is waiting for you to acknowledge it' },
  { type: 'helpdesk.policy.to_acknowledge', group: 'reminders', label: 'A company policy is waiting for you to acknowledge it', mandatory: true },
  { type: 'helpdesk.policy.overdue_report', group: 'reminders', label: 'Someone in your team is overdue acknowledging a policy' },
  { type: 'helpdesk.policy.to_publish', group: 'approvals', label: 'A policy version is waiting for you to publish it' },
  { type: 'helpdesk.policy.decided', group: 'approvals', label: 'A policy version you wrote was published or sent back' },
  // HLP-06 speak-up.
  { type: 'helpdesk.speakup.received', group: 'assignments', label: 'A speak-up report was routed to you', mandatory: true },
  { type: 'engage.moderation.routed', group: 'assignments', label: 'A feed moderator asks HR to look at someone' },
  { type: 'people.company_doc.expiring', group: 'reminders', label: 'A company document expires soon' },
  { type: 'helpdesk.ic.term_ending', group: 'reminders', label: 'An Internal Committee member\'s term ends within 30 days' },
  // HLP-07/08/09 cases.
  { type: 'helpdesk.case.update', group: 'assignments', label: 'There is an update on a case you are part of', mandatory: true },
  { type: 'helpdesk.case.task', group: 'assignments', label: 'A case needs you to carry out an action (interim relief)', mandatory: true },
  // HLP-08 founder answer 73: a manager's misconduct report is waiting for HR in scope.
  { type: 'helpdesk.case.misconduct_reported', group: 'assignments', label: 'A manager reported misconduct by someone in your HR scope' },
  // HLP-12 accident cases.
  { type: 'helpdesk.accident.reported', group: 'assignments', label: 'A workplace accident was reported to the safety team', mandatory: true, urgent: true },
  { type: 'helpdesk.accident.update', group: 'assignments', label: 'An accident case needs you (you handle it, or injury leave was recorded for your team)' },
  { type: 'helpdesk.accident.contractor_late', group: 'reminders', label: 'A contractor has not filed the ESIC accident report of a contract worker' },
  // HLP-13 collective disputes.
  { type: 'helpdesk.dispute.settlement', group: 'assignments', label: 'A dispute settlement waits for your approval, or was approved or sent back' },
  // P03 approvals engine and Service Desk 3b-2 (SD-2.03 … SD-2.05, SD-2.12).
  { type: 'workflow.approval.needed', group: 'approvals', label: 'A request needs your approval' },
  { type: 'workflow.approval.reminder', group: 'reminders', label: 'A request is still waiting for your approval' },
  { type: 'workflow.approval.decided', group: 'approvals', label: 'A request you sent or were asked about was decided' },
  // Answers 2501 / 2502: an approval you held was moved to someone else (by you, or by HR), with why.
  { type: 'workflow.approval.reassigned', group: 'approvals', label: 'An approval you held was moved to someone else' },
  { type: 'workflow.approval.no_approver', group: 'approvals', label: 'No approver was found for a request step, so someone else got it (HR, or the desk leads for desk requests)' },
  { type: 'helpdesk.request.stage', group: 'reminders', label: 'Something you ordered moved to its next stage' },
  { type: 'helpdesk.rule.notify', group: 'assignments', label: 'A desk rule sent you a message' },
  // Assessments AS-1 (answer 2009): a reviewer asked for changes to your question.
  { type: 'asmt.question.changes_requested', group: 'assignments', label: 'A reviewer asked for changes to your question' },
  // Answer 2129: once a day, questions wait for your review in the question bank.
  { type: 'asmt.question.review_waiting', group: 'reminders', label: 'Questions wait for your review' },
  // Answer 2158: someone asked for approval of a big test.
  { type: 'asmt.test.approval_requested', group: 'assignments', label: 'A test waits for your approval' },
  // Ask YukthiX (answer 2105): a feature request you sent is done.
  { type: 'help.feature_request.done', group: 'assignments', label: 'A feature request you sent is done' },
  // Helpdesk ITSM-2 (answer 1937): a planned change to an application you own.
  { type: 'helpdesk.change.scheduled', group: 'reminders', label: 'A change to an application you own is scheduled' },
  // ITSM answer 1955: a change still in progress after its window ended (to the desk's leads).
  { type: 'helpdesk.change.overrun', group: 'reminders', label: 'An IT change is running past its window' },
  // ITSM answer 2054: a scheduled standard change was not raised (a freeze, the window), to the desk's IT leads.
  { type: 'helpdesk.recurring.skipped', group: 'reminders', label: 'A scheduled standard change was not raised' },
  { type: 'helpdesk.rule.failed', group: 'reminders', label: 'A desk rule failed or stopped at its limit' },
  // Service Desk 3b-2 batch 3 (founder decision 9 Oct 2026).
  { type: 'helpdesk.msg.link_ended', group: 'reminders', label: 'A phone linked to your desk was linked in another company' },
  // M02 step 4 batch 2 (YX-AT-07).
  { type: 'time.roster.published', group: 'assignments', label: 'Your shifts for the coming days were published or changed' },
  // TIM-40: a licence your work needs expires soon, or HR asked you to renew it.
  { type: 'time.licence.expiring', group: 'reminders', label: 'A licence your work needs expires soon or must be renewed' },
  // M01 lifecycle batches 6a / 6b.
  { type: 'lifecycle.joiner.added', group: 'assignments', label: 'Someone is joining your team' },
  { type: 'journey.task.assigned', group: 'assignments', label: 'An onboarding or offboarding task was given to you or your team' },
  { type: 'journey.task.due', group: 'reminders', label: 'A checklist task is due today' },
  { type: 'journey.task.overdue', group: 'reminders', label: 'A checklist task you own is overdue' },
  { type: 'document.requested', group: 'reminders', label: 'HR asked you to upload a document' },
  { type: 'document.rejected', group: 'reminders', label: 'A document you uploaded was not accepted' },
  { type: 'document.expiring', group: 'reminders', label: 'A document of yours expires soon' },
  { type: 'work_auth.expiring', group: 'reminders', label: 'A work permit or visa of someone you look after expires soon (HR)' },
  { type: 'letter.ready', group: 'assignments', label: 'A letter for you is ready' },
  { type: 'payroll.fnf.due', group: 'reminders', label: 'A full and final settlement is due' },
  { type: 'payroll.overpayment.consent', group: 'approvals', label: 'Payroll asks you to agree to a repayment plan' },
  { type: 'payroll.bonus.submitted', group: 'approvals', label: 'A statutory bonus waits for your approval' },
  // Answer 3305 (3): payroll asks for tax proofs not sent yet.
  { type: 'payroll.tax.proof_reminder', group: 'reminders', label: 'Payroll asks you to send your tax proofs' },
  { type: 'letter.signed', group: 'reminders', label: 'A joiner or employee accepted a letter' },
  // Answer 3318 (1): a letter waiting for acceptance (the person), and one not accepted by its date (HR).
  { type: 'letter.accept_reminder', group: 'reminders', label: 'A letter is waiting for your acceptance' },
  { type: 'letter.overdue', group: 'reminders', label: 'A letter you issued was not accepted by its date' },
  { type: 'letter.cosign_declined', group: 'assignments', label: 'An extra signer declined a letter you issued' },
  { type: 'letter.recalled', group: 'assignments', label: 'A letter sent to you was recalled' },
  { type: 'preboarding.completed', group: 'reminders', label: 'A joiner finished their pre-boarding forms' },
  { type: 'preboarding.declined', group: 'reminders', label: 'A joiner declined the offer in the joining portal' },
  // HIR-09 answer 335: on the joining day, the offer's conditions still open (HR decides; nothing lapses by itself).
  { type: 'ats.offer.conditions_open', group: 'reminders', label: 'Someone joins today with offer conditions still open' },
  // Batch 6c: exits, clearance, exit interviews, assets, probation reviews.
  { type: 'exit.case.update', group: 'reminders', label: 'A resignation or exit you are part of moved on (received, accepted, withdrawn, new last day)' },
  { type: 'exit.clearance.assigned', group: 'assignments', label: 'A clearance item for a leaver was given to you or your team' },
  { type: 'exit.interview.sent', group: 'reminders', label: 'Your exit interview is ready' },
  { type: 'asset.assigned', group: 'assignments', label: 'A company asset was issued to you' },
  // IT assets answer 2714: to the asset managers of the asset's place.
  { type: 'asset.warranty.ending', group: 'reminders', label: 'An asset warranty ends soon' },
  // IT assets answer 2714 (contracts): to the asset managers of the contract's place.
  { type: 'asset.contract.notice', group: 'reminders', label: 'An asset contract reaches its notice date' },
  // IT assets answer 2718: to the asset managers of the licence's place.
  { type: 'asset.licence.expiring', group: 'reminders', label: 'A software licence expires soon' },
  // IT assets answer 2715: bookings. To IT (asset managers of the asset's place): a booking to approve, an overdue return.
  // To the person: approved or declined, cancelled by IT, due back tomorrow.
  { type: 'asset.booking.requested', group: 'approvals', label: 'An asset booking waits for your approval' },
  { type: 'asset.booking.decided', group: 'approvals', label: 'Your asset booking was approved or declined' },
  { type: 'asset.booking.cancelled', group: 'reminders', label: 'IT cancelled your asset booking' },
  { type: 'asset.booking.due', group: 'reminders', label: 'A booked asset is due back tomorrow' },
  { type: 'asset.booking.overdue', group: 'reminders', label: 'A booked asset was not brought back on time' },
  { type: 'exit.deprovisioning.failed', group: 'reminders', label: 'A step after someone left did not go through (HR)' },
  { type: 'probation.review.done', group: 'reminders', label: 'A manager reviewed a probation' },
  // HIR-13 (founder decision 6): the manager is told, never asked.
  { type: 'hiring.internal.applied', group: 'reminders', label: 'Someone in your team applied for an internal job' },
  // M06 performance PM2.
  { type: 'perf.goal.checkin_due', group: 'reminders', label: 'Your goals are due a check-in' },
  // PM3: feedback and 1:1s.
  { type: 'perf.feedback.received', group: 'mentions', label: 'A colleague gave you feedback' },
  { type: 'perf.feedback.requested', group: 'assignments', label: 'Someone asked you for feedback about a colleague' },
  { type: 'perf.one_on_one.reminder', group: 'reminders', label: 'You have a 1:1 tomorrow' },
  // PM4: review cycles.
  { type: 'perf.cycle.launched', group: 'assignments', label: 'A review cycle started and you have a review to write' },
  { type: 'perf.review.stage_due', group: 'reminders', label: 'A review you owe is ready, due soon or overdue' },
  { type: 'perf.review.digest', group: 'reminders', label: 'Every review waiting for you, once a day (when your company turns it on)' },
  { type: 'perf.review.released', group: 'reminders', label: 'Your review is released for you to read' },
  { type: 'perf.review.disagreed', group: 'assignments', label: 'An employee disagrees with their review (HR)' },
  // PM5: peer and 360° feedback.
  { type: 'perf.nomination.proposed', group: 'approvals', label: 'Someone on your team suggested a colleague to give feedback' },
  { type: 'perf.feedback.task', group: 'assignments', label: 'You were asked for feedback on a colleague\u2019s review' },
  // PM6: calibration.
  { type: 'perf.calibration.signed_off', group: 'reminders', label: 'A calibration session was signed off (HR)' },
  { type: 'perf.feedback.author_revealed', group: 'reminders', label: 'The author of an anonymous review answer was revealed (admins)' },
  // PM8: improvement plans.
  { type: 'perf.pip.started', group: 'assignments', label: 'An improvement plan for you to read and acknowledge' },
  { type: 'perf.pip.warning', group: 'approvals', label: 'Check with the case owner before deciding on an improvement plan (HR)' },
  { type: 'perf.pip.checkin_missed', group: 'reminders', label: 'An improvement plan check-in was missed (HR and the manager)' },
  { type: 'perf.pip.handed_over', group: 'assignments', label: 'An improvement plan was handed over to you' },
  { type: 'perf.pip.extended', group: 'reminders', label: 'An improvement plan was extended after it was not met' },
  // Learning: due dates of assigned courses, and who is told when one is missed.
  { type: 'learning.before_7', group: 'reminders', label: 'A course assigned to you is due in a week' },
  { type: 'learning.before_2', group: 'reminders', label: 'A course assigned to you is due in 2 days' },
  { type: 'learning.overdue', group: 'reminders', label: 'A reminder to finish a course that is overdue' },
  { type: 'learning.overdue_manager', group: 'reminders', label: 'Someone on your team missed a course due date' },
  { type: 'learning.overdue_hr', group: 'reminders', label: 'Someone is a week past a course due date (training reports)' },
  { type: 'learning.nominated', group: 'assignments', label: 'You were nominated for a training session' },
  { type: 'learning.assigned', group: 'assignments', label: 'A course was assigned to you with a due date' },
  { type: 'learning.not_started', group: 'assignments', label: 'You have not started a course assigned to you' },
  { type: 'learning.rate_report', group: 'assignments', label: 'Rate how someone in your team uses a course they finished' },
  { type: 'learning.waitlist_promoted', group: 'assignments', label: 'A seat came free for you in a training session' },
  { type: 'learning.session_changed', group: 'reminders', label: 'A training session you are in changed or was cancelled' },
  { type: 'learning.nomination_declined', group: 'reminders', label: 'Someone in your team declined a nomination' },
  { type: 'learning.rate_session', group: 'reminders', label: 'Rate a training session you attended' },
  { type: 'learning.skill_added', group: 'assignments', label: 'Someone in your team added a skill for you to confirm' },
  { type: 'learning.training_check', group: 'reminders', label: 'Is your team applying what they learnt? (training check)' },
  // M05 E4: trips and advances.
  { type: 'expense.trip.update', group: 'assignments', label: 'A trip was approved, or needs bookings from the travel desk' },
  { type: 'expense.advance.update', group: 'reminders', label: 'An expense advance was paid, is due to be settled, or is overdue' },
  // PLT-02 Team today: a manager or HR reminded you about something still waiting (today: checking in).
  // Answer 2901: the timesheet line approvals (T2-D), with their own neutral push title and a Push switch.
  { type: 'time.timesheet.lines', group: 'approvals', label: 'Timesheet hours are waiting for your approval' },
  { type: 'time.timesheet.line', group: 'approvals', label: 'Hours in your timesheet were approved, reduced or sent back' },
  { type: 'time.web_device.requested', group: 'approvals', label: 'Someone asked HR to approve a computer for web clock-in' },
  { type: 'nudge.reminder', group: 'reminders', label: 'Your manager or HR reminded you about something waiting' },
  { type: 'attendance.exceptions.reminder', group: 'reminders', label: 'HR reminded you to fix your attendance' },
  // Batch A C4 (answer 2313): a colleague named you to be told when their leave was approved (dates only).
  { type: 'leave.colleague_away', group: 'reminders', label: 'A colleague who named you will be away (dates only)' },
  // M05 E3: payment of approved claims.
  { type: 'expense.payment.update', group: 'reminders', label: 'An expense claim was paid, or its payment did not go through' },
  // EXP-08: a company card line to explain, and its reminders.
  { type: 'expense.card.update', group: 'reminders', label: 'A company card line needs you to explain it' },
  { type: 'expense.saved.reminder', group: 'reminders', label: 'A weekly reminder of saved expenses not yet on a claim' },
  // Contract labour CL-1 (answer 627): a contractor's licence ends soon.
  { type: 'clra.licence.expiring', group: 'reminders', label: 'A contractor’s licence ends soon (contract labour)' },
  // CL-5 (answer 743): a new liability alert on Vendor compliance.
  { type: 'clra.alert.new', group: 'reminders', label: 'A new contract labour compliance alert (wage, challan or proofs)' },
  // Visitors slice 2 (answer 604): a walk-in asked for you; approve within the location's minutes.
  // Settings (answers 1522, 1523): a payroll setting change waits for you; your change was decided or lapsed.
  { type: 'settings.change.waiting', group: 'approvals', label: 'A payroll setting change waits for a second person' },
  { type: 'settings.change.decided', group: 'approvals', label: 'Your payroll setting change was approved, rejected or lapsed' },
  // Answer check 3106: a scheduled report skipped a recipient with no work email.
  { type: 'library.report.recipient_skipped', group: 'reminders', label: 'Your scheduled report was not sent to someone (no work email, or they no longer open it)' },
  { type: 'library.report.schedule_paused', group: 'reminders', label: 'Your scheduled report is paused: you no longer open it' },
  // Report builder part 4: a Confidential calculated metric waits for a second person; the maker hears the outcome.
  { type: 'analytics.metric.approval', group: 'approvals', label: 'A Confidential calculated metric waits for a second person to publish it' },
  // Answers 3316 (1), 3317 (4): a metric you follow crossed its level (checked with your own access).
  { type: 'analytics.metric.alert', group: 'reminders', label: 'A metric you follow crossed the level set on its alert' },
  { type: 'analytics.metric.decided', group: 'approvals', label: 'Your calculated metric change was approved or turned down' },
  { type: 'visitor.walkin.approval.host', group: 'approvals', label: 'A walk-in visitor is asking for you at reception', urgent: true },
  // YX-SEC-25: a new bank account was let into pay early after a returned payment (APX-A: mandatory, urgent).
  { type: 'security.bank_change.applied', group: 'reminders', label: 'Your new bank account will be used for pay now (after a payment came back)', mandatory: true, urgent: true },
  // T2-G 45 (answer 2744): the scheduled company data export could not be sent to the company's storage.
  { type: 'account.export.failed', group: 'reminders', label: 'The scheduled data export to your storage did not go through' },
];

export const NOTIFICATION_TYPE_BY_KEY = new Map(NOTIFICATION_TYPES.map((t) => [t.type, t]));
/** YX-NTF-05 */
export const isMandatory = (type: string) => NOTIFICATION_TYPE_BY_KEY.get(type)?.mandatory === true;
/** YX-NTF-06 */
export const isUrgent = (type: string) => NOTIFICATION_TYPE_BY_KEY.get(type)?.urgent === true;
