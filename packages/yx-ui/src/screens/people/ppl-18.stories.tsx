import type { Meta, StoryObj } from '@storybook/react-vite';
import { ExitStepsCard, ResignationPhone, ResignationSheet, type ExitSteps } from './exits';
import { d, TODAY } from './people-data';

const meta: Meta = { title: 'Screens/People/PPL-18 · Resignation', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;
const phone = { globals: { viewport: { value: 'mobile2', isRotated: false } } };

export const Form: S = { name: 'Employee · resign with standard notice', render: () => <ResignationSheet today={TODAY} /> };
export const Shortfall: S = { name: 'Early last day (notice shortfall)', render: () => <ResignationSheet today={TODAY} requested={d(2026, 11, 6)} /> };
export const Vrs: S = { name: 'A voluntary retirement scheme is open', render: () => <ResignationSheet today={TODAY} vrs /> };
export const NoEmployment: S = { name: '· nothing to resign from', render: () => <ResignationSheet today={TODAY} live={{ state: 'ready', onRetry: () => {}, data: { today: '2026-09-29', notice: null, reasons: [], current: null, last: null }, onResign: async () => {}, onWithdraw: async () => {}, interviewHref: '#' }} /> };
export const Pending: S = { name: 'Submitted, pending (withdraw directly)', render: () => <ResignationSheet today={TODAY} current={{ requestedLwd: '2026-11-20' }} /> };
export const Accepted: S = { name: 'Accepted (withdraw needs approval)', render: () => <ResignationSheet today={TODAY} current={{ status: 'accepted', approvedLwd: '2026-11-28' }} /> };
export const WithdrawalAsked: S = { name: 'Accepted, withdrawal asked for', render: () => <ResignationSheet today={TODAY} current={{ status: 'accepted', pendingChange: { kind: 'withdrawal', reason: 'Staying on.' } }} /> };
export const InterviewReady: S = { name: 'Serving notice: exit interview ready, letter on hold', render: () => <ResignationSheet today={TODAY} current={{ status: 'accepted', interview: 'sent', lettersHeld: true }} /> };
const off = { onRetry: () => {}, data: null, onResign: async () => {}, onWithdraw: async () => {}, interviewHref: '#' };
export const Loading: S = { name: '· loading', render: () => <ResignationSheet live={{ ...off, state: 'loading' }} /> };
export const Failed: S = { name: "· couldn't load", render: () => <ResignationSheet live={{ ...off, state: 'error' }} /> };
export const Phone: S = { name: '· phone', ...phone, render: () => <ResignationPhone today={TODAY} /> };
// 3015: the leaver's clearance and assets to return, read only (the desk page under the approval).
const STEPS: ExitSteps = {
  clearance: [
    { id: 'c1', department: 'it', title: 'Return the laptop and revoke access', status: 'cleared', doneOn: '2026-10-20' },
    { id: 'c2', department: 'finance', title: 'Settle the travel advance', status: 'open', doneOn: null },
    { id: 'c3', department: 'admin', title: 'Return the ID card', status: 'open', doneOn: null },
  ],
  assets: [{ id: 'a1', name: 'MacBook Air 13', tag: 'KF-LT-0231', category: 'Laptop' }, { id: 'a2', name: 'ID card', tag: null, category: 'Access card' }],
};
export const ClearanceCard: S = { name: 'Accepted · clearance and assets to return (3015)', render: () => <ExitStepsCard steps={STEPS} /> };
export const ClearanceNotYet: S = { name: 'Accepted · clearance not added yet, nothing to return (3015)', render: () => <ExitStepsCard steps={{ clearance: [], assets: [] }} /> };
