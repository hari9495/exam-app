import type { LivePettyCash } from './expenses-petty-cash';
import type { PettyCashBox, PettyCashList } from '../expenses/live/types';

// Sample petty cash for the EXP-10 design story and the kit tests (answer 3303 (7)).
export const PETTY_LIST: PettyCashList = {
  enabled: true,
  finance: true,
  boxes: [
    { id: 'b1', name: 'Pune office', holder: { id: 'e1', name: 'Meera Joshi' }, currency: 'INR', status: 'open', balance: '3250.00', topUpsWaiting: 1, lastReconciled: '2026-10' },
    { id: 'b2', name: 'Nashik site', holder: { id: 'e2', name: 'Ravi Kumar' }, currency: 'INR', status: 'open', balance: '800.00', topUpsWaiting: 0, lastReconciled: null },
  ],
};
export const PETTY_BOX: PettyCashBox = {
  id: 'b1',
  name: 'Pune office',
  holder: { id: 'e1', name: 'Meera Joshi' },
  currency: 'INR',
  status: 'open',
  balance: '3250.00',
  reconcile: { period: '2026-11', expected: '3250.00' },
  entries: [
    { id: 'x3', kind: 'top_up', status: 'pending', amount: '5000.00', onDate: '2026-11-20', categoryCode: null, description: 'Diwali week', hasBill: false, period: null, expected: null, difference: null, reason: null, requestedBy: 'Meera Joshi', decidedBy: null, canDecide: true },
    { id: 'x2', kind: 'spend', status: 'recorded', amount: '750.00', onDate: '2026-11-12', categoryCode: 'office_supplies', description: 'Printer paper', hasBill: true, period: null, expected: null, difference: null, reason: null, requestedBy: 'Meera Joshi', decidedBy: null, canDecide: false },
    { id: 'x1', kind: 'reconcile', status: 'recorded', amount: '3900.00', onDate: '2026-10-31', categoryCode: null, description: null, hasBill: false, period: '2026-10', expected: '4000.00', difference: '-100.00', reason: 'Courier paid without a bill', requestedBy: 'Meera Joshi', decidedBy: null, canDecide: false },
  ],
  can: { topUp: true, spend: true, reconcile: true },
};
const noop = async () => ({ id: 'b1' });
export const pettyLive = (p: Partial<LivePettyCash> = {}): LivePettyCash => ({
  state: 'ready',
  onRetry: () => {},
  list: PETTY_LIST,
  box: null,
  boxState: 'ready',
  today: '2026-11-25',
  categories: [{ code: 'office_supplies', label: 'Office supplies' }, { code: 'local_conveyance', label: 'Local travel' }],
  onOpen: () => {},
  onCreate: noop,
  onSearchPeople: async () => [{ id: 'e1', name: 'Meera Joshi', code: 'E001' }],
  onTopUp: noop,
  onDecide: noop,
  onSpend: noop,
  onReconcile: noop,
  onBill: () => {},
  ...p,
});
