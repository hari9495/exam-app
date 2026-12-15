import type { Meta, StoryObj } from '@storybook/react-vite';
import { BudgetsScreen } from './expenses-budgets';
import { BUDGETS, budgetsLive } from './expenses-budgets-samples';

// Answer 3313 (1): budget against actual for finance, a manager's read-only view, the checks off, loading.
const meta: Meta = { title: 'Screens/Expenses/EXP-11 · Budgets', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

export const Finance: S = { render: () => <BudgetsScreen live={budgetsLive()} /> };
export const Manager: S = { name: "A manager (their team's budgets, read only)", render: () => <BudgetsScreen live={budgetsLive({ list: { ...BUDGETS, canEdit: false, options: null, budgets: BUDGETS.budgets.filter((b) => b.scopeType !== 'category') } })} /> };
export const Block: S = { name: 'Claims over a budget refused', render: () => <BudgetsScreen live={budgetsLive({ list: { ...BUDGETS, mode: 'block' } })} /> };
export const Off: S = { name: 'Budget checks off', render: () => <BudgetsScreen live={budgetsLive({ list: { ...BUDGETS, mode: 'off' } })} /> };
export const Empty: S = { render: () => <BudgetsScreen live={budgetsLive({ list: { ...BUDGETS, budgets: [] } })} /> };
export const Loading: S = { render: () => <BudgetsScreen live={budgetsLive({ state: 'loading', list: null })} /> };
