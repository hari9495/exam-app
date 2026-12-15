import type { LiveBudgets } from './expenses-budgets';
import type { ExpenseBudgetList } from '../expenses/live/types';

// Sample budgets for the EXP-11 design story and the kit tests (answer 3313 (1)).
export const BUDGETS: ExpenseBudgetList = {
  mode: 'warn',
  warnPct: 80,
  canEdit: true,
  options: {
    category: [{ value: 'meals', label: 'Meals' }, { value: 'travel', label: 'Travel' }],
    department: [{ value: 'd1', label: 'Sales' }],
    cost_centre: [{ value: 'c1', label: 'West region (CC-W)' }],
  },
  budgets: [
    { id: 'g1', scopeType: 'department', scopeKey: 'd1', label: 'Sales', fromOn: '2026-10-01', toOn: '2026-12-31', amount: '200000.00', currency: 'INR', used: '172000.00', left: '28000.00', pct: 86, version: 1 },
    { id: 'g2', scopeType: 'category', scopeKey: 'meals', label: 'Meals', fromOn: '2026-11-01', toOn: '2026-11-30', amount: '50000.00', currency: 'INR', used: '54000.00', left: '-4000.00', pct: 108, version: 2 },
    { id: 'g3', scopeType: 'employee', scopeKey: 'e1', label: 'Ravi Kumar', fromOn: '2026-11-01', toOn: '2026-11-30', amount: '15000.00', currency: 'INR', used: '4200.00', left: '10800.00', pct: 28, version: 1 },
  ],
};
export const budgetsLive = (p: Partial<LiveBudgets> = {}): LiveBudgets => ({
  state: 'ready',
  onRetry: () => undefined,
  list: BUDGETS,
  today: '2026-11-20',
  onCreate: async () => ({}),
  onChange: async () => ({}),
  onSearchPeople: async () => [{ id: 'e1', name: 'Ravi Kumar', code: 'E-101' }],
  ...p,
});
