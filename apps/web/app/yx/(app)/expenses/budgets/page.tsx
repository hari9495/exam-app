'use client';

import { BudgetsScreen, type ExpenseBudgetList } from '@yukthix/ui/expenses';
import { loadState, todayIst } from '../../../../../lib/yx-org';
import { useExp, useExpGet, useExpWrite } from '../../../../../lib/yx-expenses';

// Expenses › Budgets (answer 3313 (1), EXP-11): budget against actual. The API decides who sees what (finance: every
// budget; a manager: their direct reports' person, department and cost-centre budgets) and who may set them.
export default function YxBudgetsPage() {
  const list = useExp<ExpenseBudgetList>('/budgets');
  const write = useExpWrite();
  const get = useExpGet();
  return (
    <BudgetsScreen
      live={{
        state: loadState(list),
        onRetry: () => void list.refetch(),
        list: list.data ?? null,
        today: todayIst(),
        onCreate: (input) => write('POST', '/budgets', input),
        onChange: (id, amount, version, end) => write('PATCH', `/budgets/${encodeURIComponent(id)}`, { amount, version, ...(end ? { action: 'end' } : {}) }),
        onSearchPeople: (q) => get<{ id: string; name: string; code: string | null }[]>(`/budgets/people?q=${encodeURIComponent(q)}`),
      }}
    />
  );
}
