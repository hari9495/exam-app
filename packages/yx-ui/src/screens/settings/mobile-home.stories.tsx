// Mobile tab map (APX-D §5): first run (MOB-01), Home tab (MOB-02 and Home flows), Time and Pay tab landings, expenses.
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  MobileAnnouncementScreen,
  MobileAppLockScreen,
  MobileOfflineCheckInScreen,
  MobileExpensesScreen,
  MobileFirstRunScreen,
  MobileHomeScreen,
  MobileKudosScreen,
  MobilePayTabScreen,
  MobileTeamMemberScreen,
  type LiveMobileTeamMember,
  type TeamMemberSummary,
  MobileTimeTabScreen,
  MobileTodosScreen,
} from './mobile-home';
import './settings.css';

const meta: Meta = {
  title: 'Screens/Mobile/Home tab, first run, Time and Pay',
  parameters: { layout: 'fullscreen' },
  globals: { viewport: { value: 'mobile2', isRotated: false } },
};
export default meta;
type S = StoryObj;

export const FirstRunOtp: S = { name: 'MOB-01 First run · sign in with OTP', render: () => <MobileFirstRunScreen step="otp" /> };
export const FirstRunOtpError: S = { name: 'MOB-01 First run · wrong code', render: () => <MobileFirstRunScreen step="otp" otpError /> };
export const FirstRunLanguage: S = { name: 'MOB-01 First run · language', render: () => <MobileFirstRunScreen step="language" /> };
export const FirstRunNotifications: S = { name: 'MOB-01 First run · notifications', render: () => <MobileFirstRunScreen step="notifications" /> };
export const FirstRunDevice: S = { name: 'MOB-01 First run · device binding (restricted staff)', render: () => <MobileFirstRunScreen step="device" restricted /> };
// Answer 3347 (store app): the device step's other states, the app lock and the offline check-in.
export const FirstRunDeviceWaiting: S = { name: 'MOB-01 First run · device link · waiting for HR', render: () => <MobileFirstRunScreen step="device" restricted link="waiting" /> };
export const FirstRunDeviceApproved: S = { name: 'MOB-01 First run · device link · approved', render: () => <MobileFirstRunScreen step="device" restricted link="approved" /> };
export const FirstRunDeviceLost: S = { name: 'MOB-01 First run · device link · phone reported lost', render: () => <MobileFirstRunScreen step="device" restricted link="lost" /> };
export const AppLock: S = { name: 'Store app · biometric unlock', render: () => <MobileAppLockScreen /> };
export const AppLockFailed: S = { name: 'Store app · biometric unlock · not recognised', render: () => <MobileAppLockScreen failed /> };
export const OfflineCheckIn: S = { name: 'Store app · offline check-in · waiting to sync', render: () => <MobileOfflineCheckInScreen /> };
export const OfflineCheckInEmpty: S = { name: 'Store app · offline check-in · nothing waiting', render: () => <MobileOfflineCheckInScreen queue={[]} /> };
export const OfflineCheckInTooOld: S = { name: 'Store app · offline check-in · too old to send', render: () => <MobileOfflineCheckInScreen queue={[{ id: 'q0', kind: 'in', at: new Date(2026, 9, 8, 9, 5), tooOld: true }, { id: 'q1', kind: 'out', at: new Date(2026, 9, 12, 18, 41) }]} /> };
export const FirstRunInstall: S = { name: 'MOB-01 First run · add to home screen', render: () => <MobileFirstRunScreen step="install" /> };

export const HomeEmployee: S = { name: 'MOB-02 Home · employee', render: () => <MobileHomeScreen /> };
export const HomeCheckedIn: S = { name: 'MOB-02 Home · checked in', render: () => <MobileHomeScreen checkedIn /> };
export const HomeManagerTeam: S = { name: 'MOB-02 Home · manager Team segment', render: () => <MobileHomeScreen manager defaultSegment="team" /> };
export const HomeNoTodos: S = { name: 'MOB-02 Home · nothing to do', render: () => <MobileHomeScreen todos={[]} /> };
export const HomeOffline: S = { name: 'MOB-02 Home · offline', render: () => <MobileHomeScreen state="offline" /> };
export const HomeLoading: S = { name: 'MOB-02 Home · loading', render: () => <MobileHomeScreen state="loading" /> };
export const HomeError: S = { name: 'MOB-02 Home · error', render: () => <MobileHomeScreen state="error" /> };

export const Todos: S = { name: 'Home · to-dos', render: () => <MobileTodosScreen /> };
export const TodosEmpty: S = { name: 'Home · to-dos · empty', render: () => <MobileTodosScreen todos={[]} /> };
export const Announcement: S = { name: 'Home · announcement to acknowledge', render: () => <MobileAnnouncementScreen /> };
export const AnnouncementDone: S = { name: 'Home · announcement acknowledged', render: () => <MobileAnnouncementScreen acknowledged /> };
export const Kudos: S = { name: 'Home · give kudos', render: () => <MobileKudosScreen /> };
export const KudosSent: S = { name: 'Home · kudos sent', render: () => <MobileKudosScreen sent /> };
export const TeamMember: S = { name: 'Home · Team · member profile', render: () => <MobileTeamMemberScreen /> };
// 2995: the live summary (the manager chain only; no pay or personal fields).
const MEMBER: TeamMemberSummary = {
  today: '2026-10-12',
  person: { id: 'e1', name: 'Sana Nizami', role: 'Quality Inspector', team: 'Quality', location: 'Chennai office', manager: 'Karthik Subramanian', direct: false },
  todayState: { state: 'late', firstIn: '2026-10-12T04:35:00Z', lateMinutes: 35 },
  month: { present: 8, late: 2, missing: 1, absent: 0, leave: 1 },
  balances: [{ name: 'Casual leave', available: 4 }, { name: 'Earned leave', available: 11.5 }],
  requests: [{ id: 'r1', kind: 'leave', title: 'Earned leave', from: '2026-10-20', to: '2026-10-22', days: 3 }, { id: 'r2', kind: 'regularise', title: 'regularise', from: '2026-10-09', to: '2026-10-09', days: null }],
};
const memberLive = (over: Partial<LiveMobileTeamMember> = {}): LiveMobileTeamMember => ({ state: 'ready', onRetry: () => undefined, data: MEMBER, ...over });
export const TeamMemberLive: S = { name: 'Home · Team · member · live (an indirect report)', render: () => <MobileTeamMemberScreen live={memberLive()} /> };
export const TeamMemberNotFound: S = { name: 'Home · Team · member · live (not in my team)', render: () => <MobileTeamMemberScreen live={memberLive({ state: 'not-found', data: null })} /> };

export const TimeTab: S = { name: 'Time tab · landing', render: () => <MobileTimeTabScreen /> };
export const TimeTabLongLeave: S = { name: 'Time tab · on long leave', render: () => <MobileTimeTabScreen longLeave /> };
export const PayTab: S = { name: 'Pay tab · landing', render: () => <MobilePayTabScreen /> };
export const PayTabNoEwa: S = { name: 'Pay tab · earned wage access off', render: () => <MobilePayTabScreen ewa={false} /> };
export const Expenses: S = { name: 'Pay · expenses (camera-first)', render: () => <MobileExpensesScreen /> };
export const ExpensesEmpty: S = { name: 'Pay · expenses · empty', render: () => <MobileExpensesScreen claims={[]} /> };
