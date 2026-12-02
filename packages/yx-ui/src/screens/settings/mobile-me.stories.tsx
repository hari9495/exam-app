// Mobile tab map (APX-D §5): Requests tab, Me tab, Me › More and MOB-03 settings & security.
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  MobileCareersScreen,
  MobileCustomRequestScreen,
  MobileDocumentsScreen,
  MobileGrowthScreen,
  MobileHelpTicketsScreen,
  MobileLearningScreen,
  MobileMeTabScreen,
  MobileMoreScreen,
  MobileMyExitScreen,
  type LiveMobileMyExit,
  type MyExitSummary,
  MobilePolicyAckScreen,
  MobilePresenceConsentScreen,
  MobilePrivacyScreen,
  MobileProbationReviewScreen,
  MobileProfileScreen,
  MobileRequestTypePickerScreen,
  MobileRequestsTabScreen,
  MobileRewardsScreen,
  MobileSettingsScreen,
  MobileSpeakUpScreen,
  MobileTimesheetApprovalsScreen,
  MobileVisitorsScreen,
} from './mobile-me';
import './settings.css';
import { YxI18nProvider } from '../../i18n';

const meta: Meta = {
  title: 'Screens/Mobile/Requests and Me tabs',
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};
export default meta;
type S = StoryObj;

export const RequestsMine: S = { name: 'Requests tab · mine', render: () => <MobileRequestsTabScreen /> };
export const RequestsTeam: S = { name: 'Requests tab · team (manager)', render: () => <MobileRequestsTabScreen defaultSegment="team" /> };
export const RequestsEmployee: S = { name: 'Requests tab · employee (no team)', render: () => <MobileRequestsTabScreen manager={false} /> };
// 2951: the line under each request worded by the kit from the parts the web passes.
const MINE_PARTS = [
  { id: 'm1', title: 'Earned leave · 6–8 Oct', sub: '', where: { state: 'pending' as const, waitingOn: 'Karthik Subramanian', on: new Date(2026, 8, 24) }, status: 'Pending', tone: 'info' as const, href: '#' },
  { id: 'm2', title: 'Internet reimbursement · ₹1,000', sub: '', where: { state: 'approved' as const, on: new Date(2026, 8, 28) }, status: 'Approved', tone: 'success' as const, href: '#' },
  { id: 'm3', title: 'Address change', sub: '', where: { state: 'rejected' as const, on: new Date(2026, 8, 13) }, status: 'Rejected', tone: 'danger' as const, href: '#' },
];
export const RequestsMineHindi: S = {
  name: 'Requests tab · mine · Hindi',
  render: () => (
    <YxI18nProvider locale="hi">
      <MobileRequestsTabScreen manager={false} live={{ mine: MINE_PARTS, team: null, onNavigate: () => undefined }} />
    </YxI18nProvider>
  ),
};
export const TypePicker: S = { name: 'Requests · type picker with custom types', render: () => <MobileRequestTypePickerScreen /> };
export const CustomRequest: S = { name: 'Requests · custom request type form', render: () => <MobileCustomRequestScreen /> };
export const CustomRequestSent: S = { name: 'Requests · custom request sent', render: () => <MobileCustomRequestScreen sent /> };
export const Probation: S = { name: 'Requests · probation review (confirm)', render: () => <MobileProbationReviewScreen /> };
export const ProbationExtend: S = { name: 'Requests · probation review (extend)', render: () => <MobileProbationReviewScreen decision="extend" /> };
export const ProbationError: S = { name: 'Requests · probation review · missing reason', render: () => <MobileProbationReviewScreen decision="terminate" errors /> };
export const Timesheets: S = { name: 'Requests · timesheet approvals (project manager)', render: () => <MobileTimesheetApprovalsScreen /> };
export const TimesheetsEmpty: S = { name: 'Requests · timesheet approvals · empty', render: () => <MobileTimesheetApprovalsScreen empty /> };

export const MeTab: S = { name: 'Me tab · landing', render: () => <MobileMeTabScreen /> };
export const MeTabNotice: S = { name: 'Me tab · serving notice', render: () => <MobileMeTabScreen servingNotice /> };
export const More: S = { name: 'Me · More', render: () => <MobileMoreScreen /> };
export const Profile: S = { name: 'Me · profile and change requests', render: () => <MobileProfileScreen /> };
export const ProfileNoPending: S = { name: 'Me · profile · no pending change', render: () => <MobileProfileScreen pending={false} /> };
export const Documents: S = { name: 'Me · documents, letters, certificates', render: () => <MobileDocumentsScreen /> };
export const Policy: S = { name: 'Me · policy acknowledgement (click)', render: () => <MobilePolicyAckScreen /> };
export const PolicyOtp: S = { name: 'Me · policy acknowledgement (OTP)', render: () => <MobilePolicyAckScreen method="otp" /> };
export const PolicyDone: S = { name: 'Me · policy acknowledged', render: () => <MobilePolicyAckScreen done /> };
export const Growth: S = { name: 'Me · goals, check-ins, 1:1s, review', render: () => <MobileGrowthScreen /> };
export const GrowthPip: S = { name: 'Me · PIP acknowledgement', render: () => <MobileGrowthScreen pip /> };
export const Learning: S = { name: 'Me · learning, my tests, skills', render: () => <MobileLearningScreen /> };
export const Help: S = { name: 'Me · help centre and my tickets', render: () => <MobileHelpTicketsScreen /> };
export const HelpEmpty: S = { name: 'Me · help centre · no tickets', render: () => <MobileHelpTicketsScreen empty /> };
export const SpeakUp: S = { name: 'Me · speak up (grievance, POSH, ethics)', render: () => <MobileSpeakUpScreen /> };
export const SpeakUpCode: S = { name: 'Me · speak up · anonymous access code', render: () => <MobileSpeakUpScreen anonymousDone /> };
export const Careers: S = { name: 'Me · referrals and internal jobs', render: () => <MobileCareersScreen /> };
export const Rewards: S = { name: 'Me · rewards', render: () => <MobileRewardsScreen /> };
export const Visitors: S = { name: 'Me · my visitors', render: () => <MobileVisitorsScreen /> };
export const VisitorsArrived: S = { name: 'Me · my visitors · arrival alert', render: () => <MobileVisitorsScreen arrived /> };
export const Presence: S = { name: 'Me · presence consent (given)', render: () => <MobilePresenceConsentScreen /> };
export const PresenceNone: S = { name: 'Me · presence consent (not given)', render: () => <MobilePresenceConsentScreen given={false} /> };
export const Exit: S = { name: 'Me · my exit (clearance, interview, assets)', render: () => <MobileMyExitScreen /> };
// 2994: my exit live (read only).
const exitLive = (exit: MyExitSummary['exit']): LiveMobileMyExit => ({ state: 'ready', onRetry: () => undefined, data: { today: '2026-09-29', exit }, resignationHref: '#', interviewHref: '#', onNavigate: () => undefined });
const EXIT_SAMPLE: MyExitSummary['exit'] = {
  status: 'accepted', submittedOn: '2026-08-31', lastDay: '2026-10-30', interview: 'sent',
  clearance: [
    { id: 'c1', department: 'it', title: 'Return the laptop and revoke access', status: 'cleared', doneOn: '2026-09-25' },
    { id: 'c2', department: 'finance', title: 'Settle the travel advance', status: 'open', doneOn: null },
    { id: 'c3', department: 'admin', title: 'Return the ID card', status: 'open', doneOn: null },
  ],
  assets: [{ id: 'a1', name: 'MacBook Air 13', tag: 'KF-LT-0231', category: 'Laptop' }, { id: 'a2', name: 'ID card', tag: null, category: 'Access card' }],
};
export const ExitLive: S = { name: 'Me · my exit · live (serving notice)', render: () => <MobileMyExitScreen live={exitLive(EXIT_SAMPLE)} /> };
export const ExitLiveNone: S = { name: 'Me · my exit · live (not resigned)', render: () => <MobileMyExitScreen live={exitLive(null)} /> };
export const Privacy: S = { name: 'Me · privacy, who accessed my data', render: () => <MobilePrivacyScreen /> };
export const Settings: S = { name: 'MOB-03 Settings and security', render: () => <MobileSettingsScreen /> };
export const SettingsSignOut: S = { name: 'MOB-03 Settings · sign out everywhere', render: () => <MobileSettingsScreen confirmSignOut /> };
