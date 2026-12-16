import { figures, splitBy, type ExitRow, type HeadRow as AttritionHead } from '../people/attrition';
import { calcMetric } from './calc-metrics';
import { objectSource } from './object-sources';
import type { ObjectDefinition } from '../custom-objects/object-rules';
import { ageBand, bandLimits, bandNames, earlyExit, serviceBand, AGE_BANDS_DEFAULT, SERVICE_BANDS_DEFAULT, cell, thinEvents, metricOf, minGroupOf, monthCells, monthMinFor, monthEnds, offeredField, splitCells, type EventRow, type HeadRow } from './metric-rules';

// Report builder part 1: the metric layer's pure rules (suppression, the floor, identical attrition numbers).
const days = monthEnds('2025-04', '2025-06');
const heads = (dept: string, n: number, prefix: string): HeadRow[] => days.flatMap((day) => Array.from({ length: n }, (_, i) => ({ emp: `${prefix}${i}`, day, dims: { department: dept } })));
const exit = (dept: string, kind: string | null, day = '2025-05-20'): EventRow => ({ emp: `x-${dept}-${kind}-${day}`, day, weight: 1, kind, dims: { department: dept } });

describe('metric layer rules', () => {
  it('YX-SEC-14: the minimum is never below 5; a company may raise it', () => {
    expect(minGroupOf(undefined)).toBe(5);
    expect(minGroupOf('3')).toBe(5);
    expect(minGroupOf('8')).toBe(8);
    expect(minGroupOf('rubbish')).toBe(5);
  });

  it('headcount and attrition are the same numbers as People › Headcount and attrition', () => {
    const H = [...heads('d1', 12, 'a'), ...heads('d2', 30, 'b'), ...heads('d3', 7, 'c')];
    const E = [exit('d1', 'employee'), exit('d1', 'company'), exit('d2', 'employee'), exit('d2', null), exit('d3', 'employee')];
    const asOld = (h: HeadRow): AttritionHead => ({ day: h.day, entity: null, department: h.dims.department ?? null, location: null, grade: null });
    const asOldExit = (e: EventRow): ExitRow => ({ entity: null, department: e.dims.department ?? null, location: null, grade: null, initiatedBy: e.kind === 'employee' || e.kind === 'company' ? e.kind : null });
    const old = figures(days, H.map(asOld), E.map(asOldExit));
    expect(cell(metricOf('workforce.headcount')!, days, H, E).value).toBe(old.avgHeadcount);
    expect(cell(metricOf('workforce.attrition_rate')!, days, H, E).value).toBe(old.rate);
    expect(cell(metricOf('workforce.voluntary_attrition_rate')!, days, H, E).value).toBe(old.voluntaryRate);
    expect(cell(metricOf('workforce.exits')!, days, H, E).value).toBe(old.exits);
    // The split hides the same groups as the attrition page, at the floor and at a company's raised minimum (3103).
    for (const min of [5, 8, 13]) {
      const oldSplit = splitBy('department', days, H.map(asOld), E.map(asOldExit), min);
      const newSplit = splitCells(metricOf('workforce.attrition_rate')!, 'department', days, H, E, min);
      expect(newSplit.map((g) => [g.id, g.hidden, g.hidden ? null : g.value]).sort()).toEqual(oldSplit.map((g) => [g.id, g.hidden, g.hidden ? null : g.rate]).sort());
    }
    // Under the company's minimum both pages give no split (the explorer's total check, the attrition page's split).
    const total = cell(metricOf('workforce.headcount')!, days, H, E);
    expect(splitBy('department', days, H.map(asOld), E.map(asOldExit), 50)).toEqual([]);
    expect(total.size < 50).toBe(true);
  });

  it('YX-SEC-14: negative: a group under the minimum is hidden, and secondary suppression hides the next smallest', () => {
    const H = [...heads('big', 40, 'a'), ...heads('mid', 9, 'b'), ...heads('tiny', 3, 'c')];
    const g = splitCells(metricOf('workforce.headcount')!, 'department', days, H, [], 5);
    expect(g.find((x) => x.id === 'tiny')!.hidden).toBe(true);
    // Only one would be hidden, so the smallest shown one (mid) is hidden too: tiny = total - big - mid is not knowable.
    expect(g.find((x) => x.id === 'mid')!.hidden).toBe(true);
    expect(g.find((x) => x.id === 'big')).toMatchObject({ hidden: false, value: 40 });
    // Two small groups hidden already: nothing more is hidden.
    const g2 = splitCells(metricOf('workforce.headcount')!, 'department', days, [...H, ...heads('tiny2', 2, 'd')], [], 5);
    expect(g2.filter((x) => x.hidden).map((x) => x.id).sort()).toEqual(['tiny', 'tiny2']);
    // A company that raised the minimum to 10 hides mid on its own.
    expect(splitCells(metricOf('workforce.headcount')!, 'department', days, [...H, ...heads('tiny2', 2, 'd')], [], 10).find((x) => x.id === 'mid')!.hidden).toBe(true);
  });

  it('a month with fewer people than the minimum shows no figure', () => {
    const H = [...heads('d1', 6, 'a').filter((h) => h.day !== days[1]), ...heads('d1', 3, 'a').filter((h) => h.day === days[1])];
    const m = monthCells(metricOf('workforce.headcount')!, days, H, [], 5);
    expect(m.map((x) => x.hidden)).toEqual([false, true, false]);
    expect(m[1]!.value).toBeNull();
  });

  it('leave days per person and the age bands', () => {
    const H = heads('d1', 10, 'a');
    const E: EventRow[] = [{ emp: 'a1', day: '2025-04-10', weight: 1, kind: 'leave', dims: { department: 'd1' } }, { emp: 'a2', day: '2025-05-10', weight: 0.5, kind: 'leave', dims: { department: 'd1' } }];
    expect(cell(metricOf('leave.days_taken')!, days, H, E).value).toBe(1.5);
    expect(cell(metricOf('leave.days_per_head')!, days, H, E).value).toBe(0.2);
    expect(ageBand('2001-06-30', '2026-06-30')).toBe('25–34');
    expect(ageBand('2001-07-01', '2026-06-30')).toBe('Under 25');
    expect(ageBand(null, '2026-06-30')).toBeNull();
  });
  it('3103: company-wide unfiltered months show at every range; scoped or filtered months keep the minimum', () => {
    // Two people all quarter: under 5 every month. A long range whose total reaches 5 must not hide these months.
    const two = heads('Sales', 2, 's');
    const cw = monthCells(metricOf('workforce.headcount')!, days, two, [], monthMinFor(true, false, 5));
    expect(cw.every((x) => !x.hidden && x.value === 2)).toBe(true);
    expect(monthMinFor(true, false, 5)).toBe(0);
    expect(monthMinFor(true, true, 5)).toBe(5);
    expect(monthMinFor(false, false, 7)).toBe(7);
    const scoped = monthCells(metricOf('workforce.headcount')!, days, two, [], monthMinFor(false, false, 5));
    expect(scoped.every((x) => x.hidden && x.value === null)).toBe(true);
  });

  it('offers a governed split or filter only when it is not Special and the viewer holds a key that opens it', () => {
    const holds = (keys: string[]) => (k: string) => keys.includes(k);
    const personal = { cls: 'personal', baseKeys: ['employee.personal.view'] };
    expect(offeredField(personal, holds(['employee.personal.view']))).toBe(true);
    expect(offeredField(personal, holds(['employee.profile.view']))).toBe(false);
    expect(offeredField({ cls: 'special', baseKeys: ['employee.identity.view'] }, holds(['employee.identity.view']))).toBe(false);
    expect(offeredField({ cls: 'confidential', baseKeys: ['employee.identity.view'] }, holds([]))).toBe(false);
  });
});

describe('part 5 metrics', () => {
  const ev = (kind: string, weight = 1, emp = 'a1'): EventRow => ({ emp, day: '2025-05-10', weight, kind, dims: { department: 'd1' } });
  const H = heads('d1', 10, 'a');
  it('expenses: claims, the approved amount (approved in full or part only) and claims per person', () => {
    const E = [ev('submitted', 0), ev('approved', 1200.5), ev('partly_approved', 300), ev('rejected', 0), ev('sent_back', 0)];
    expect(cell(metricOf('expense.claims')!, days, H, E).value).toBe(5);
    expect(cell(metricOf('expense.approved_amount')!, days, H, E).value).toBe(1500.5);
    expect(cell(metricOf('expense.claims_per_head')!, days, H, E).value).toBe(0.5);
  });
  it('learning: enrolments, completions and the completion rate of those assigned in the period', () => {
    const E = [ev('assigned'), ev('assigned'), ev('assigned_completed'), ev('assigned_completed'), ev('completed'), ev('completed'), ev('completed')];
    expect(cell(metricOf('learning.enrolments')!, days, H, E).value).toBe(4);
    expect(cell(metricOf('learning.completions')!, days, H, E).value).toBe(3);
    expect(cell(metricOf('learning.completion_rate')!, days, H, E).value).toBe(50);
  });
  it('performance: reviews released and the average of scored ones; negative: unscored reviews do not pull the average down', () => {
    const E = [ev('scored', 4), ev('scored', 3), ev('unscored', 0)];
    expect(cell(metricOf('perf.reviews_released')!, days, H, E).value).toBe(3);
    expect(cell(metricOf('perf.average_score')!, days, H, E).value).toBe(3.5);
    expect(cell(metricOf('perf.average_score')!, days, H, [ev('unscored', 0)]).value).toBeNull();
  });
  it('pay: gross, employer cost and average gross are Confidential and never mix the three figures', () => {
    const E = [ev('gross', 50000), ev('net', 42000), ev('cost', 56000), ev('gross', 30000, 'a2'), ev('net', 26000, 'a2'), ev('cost', 33600, 'a2')];
    expect(cell(metricOf('pay.gross')!, days, H, E).value).toBe(80000);
    expect(cell(metricOf('pay.employer_cost')!, days, H, E).value).toBe(89600);
    expect(cell(metricOf('pay.average_gross')!, days, H, E).value).toBe(40000);
    for (const k of ['pay.gross', 'pay.employer_cost', 'pay.average_gross']) expect(metricOf(k)!.sensitivity).toBe('Confidential');
  });
  it('desk: tickets raised, the share solved and the first reply; negative: tickets with no reply do not count as 0 hours', () => {
    const E = [ev('created'), ev('created'), ev('created'), ev('created'), ev('solved'), ev('solved'), ev('solved'), ev('responded', 1), ev('responded', 4)];
    expect(cell(metricOf('desk.tickets_created')!, days, H, E).value).toBe(4);
    expect(cell(metricOf('desk.solved_rate')!, days, H, E).value).toBe(75);
    expect(cell(metricOf('desk.first_response_hours')!, days, H, E).value).toBe(2.5);
    expect(cell(metricOf('desk.first_response_hours')!, days, H, [ev('created')]).value).toBeNull();
    expect(cell(metricOf('desk.solved_rate')!, days, H, []).value).toBeNull();
  });
  it('security review MUST: one released review in a group of 12 shows no number (split, total check, months, company-wide months too)', () => {
    const twelve = heads('Finance', 12, 'f');
    const ten = heads('Sales', 10, 's');
    const one = [{ emp: 'f0', day: '2025-06-10', weight: 2, kind: 'scored', dims: { department: 'Finance' } }];
    const five = [0, 1, 2, 3, 4].map((i) => ({ emp: `s${i}`, day: '2025-06-10', weight: 4, kind: 'scored', dims: { department: 'Sales' } }));
    const avg = metricOf('perf.average_score')!;
    const g = splitCells(avg, 'department', days, [...twelve, ...ten], [...one, ...five], 5);
    expect(g.find((x) => x.id === 'Finance')!.hidden).toBe(true);
    expect(thinEvents(avg, one, 5)).toBe(true);
    expect(thinEvents(avg, five, 5)).toBe(false);
    // A company-wide month (minimum 0 for heads) still needs 5 people behind its events.
    const m = monthCells(avg, days, twelve, one, monthMinFor(true, false, 5), 5);
    expect(m.every((x) => x.hidden && x.value === null)).toBe(true);
    // Negative: headcount figures are not event figures; one off-cycle payslip is one person's pay.
    expect(thinEvents(metricOf('workforce.headcount')!, [], 5)).toBe(false);
    expect(thinEvents(metricOf('pay.gross')!, [{ emp: 'f1', day: '2025-06-01', weight: 90000, kind: 'gross', dims: {} }], 5)).toBe(true);
  });

  describe('part 5 verify: people are counted only among the events a figure reads', () => {
    const ev = (n: number, kind: (i: number) => string, extra: Record<string, unknown> = {}) =>
      Array.from({ length: n }, (_x, i) => ({ emp: `p${i}`, day: '2025-06-10', weight: 3, kind: kind(i), dims: { department: 'Ops' }, ...extra }));
    it('5 released reviews with only 1 scored hide the average; 5 scored show it', () => {
      expect(thinEvents(metricOf('perf.average_score')!, ev(5, (i) => (i ? 'unscored' : 'scored')), 5)).toBe(true);
      expect(thinEvents(metricOf('perf.average_score')!, ev(5, () => 'scored'), 5)).toBe(false);
      expect(thinEvents(metricOf('perf.reviews_released')!, ev(5, (i) => (i ? 'unscored' : 'scored')), 5)).toBe(false);
    });
    it('5 claimants with 1 approved hide the approved amount, not the claim count', () => {
      const claims = ev(5, (i) => (i ? 'submitted' : 'approved'));
      expect(thinEvents(metricOf('expense.approved_amount')!, claims, 5)).toBe(true);
      expect(thinEvents(metricOf('expense.claims')!, claims, 5)).toBe(false);
    });
    it('5 records with the number filled on 1 hide its total, not the record count', () => {
      const fields = [{ key: 'cost', type: 'number', label: 'Cost', dataClass: 'internal', statutory: false }];
      const [records, cost] = objectSource({ key: 'asset', pluralLabel: 'Assets', scopeModel: 'entity' }, { fields, form: { sections: [{ fields }] } } as unknown as ObjectDefinition);
      const rows = [...ev(5, () => 'record'), ...ev(1, () => 'cost')];
      expect(thinEvents(cost!, rows, 5)).toBe(true);
      expect(thinEvents(records!, rows, 5)).toBe(false);
    });
    it('a calculated metric is too thin when any input is: perf.average_score * 1 with one scored review in a group of 12', () => {
      const calc = calcMetric({ key: 'custom.score_x', name: 'Score', description: '', formula: 'perf.average_score * 1', unit: 'number', version: 1, sensitivity: 'Confidential', owner: 'x' } as Parameters<typeof calcMetric>[0]);
      const g = splitCells(calc, 'department', days, heads('Finance', 12, 'f'), [{ emp: 'f0', day: '2025-06-10', weight: 2, kind: 'scored', dims: { department: 'Finance' } }], 5);
      expect(g.find((x) => x.id === 'Finance')!.hidden).toBe(true);
    });
    it('SHOULD: one person’s 3 leave days in a team of 8 show no number; absent and late days too', () => {
      const one = [0, 1, 2].map((i) => ({ emp: 'o0', day: `2025-06-1${i}`, weight: 1, kind: 'leave', dims: { department: 'Ops' } }));
      const g = splitCells(metricOf('leave.days_taken')!, 'department', days, heads('Ops', 8, 'o'), one, 5);
      expect(g.find((x) => x.id === 'Ops')!.hidden).toBe(true);
      expect(thinEvents(metricOf('time.absent_days')!, ev(1, () => 'absent'), 5)).toBe(true);
      expect(thinEvents(metricOf('time.late_days')!, ev(1, () => 'late'), 5)).toBe(true);
      // Exits and attrition stay as they are.
      expect(thinEvents(metricOf('workforce.exits')!, ev(1, () => 'employee'), 5)).toBe(false);
    });
  });

  describe('answers 3315 and 3317: workforce metrics, bands and exit insight', () => {
    const d2 = monthEnds('2025-04', '2025-05');
    const H = (n: number, dept = 'd1', day = d2) => day.flatMap((x) => Array.from({ length: n }, (_, i) => ({ emp: `p${i}`, day: x, dims: { department: dept } })));
    const ev = (emp: string, kind: string | null, dims: Record<string, string | null> = { department: 'd1' }, early?: boolean): EventRow => ({ emp, day: '2025-05-10', weight: 1, kind, dims, ...(early === undefined ? {} : { early }) });

    it('hires, net growth, retention and early turnover', () => {
      const heads = [...H(10), ...d2.map((day) => ({ emp: 'gone', day: day === d2[0] ? day : 'x', dims: { department: 'd1' } }))].filter((h) => h.day !== 'x');
      const events = [ev('h1', 'hire'), ev('h2', 'hire'), ev('h3', 'hire'), ev('gone', 'employee', { department: 'd1' }, true), ev('x2', 'company', { department: 'd1' }, false)];
      expect(cell(metricOf('workforce.hires')!, d2, heads, events).value).toBe(3);
      expect(cell(metricOf('workforce.exits')!, d2, heads, events).value).toBe(2); // joiners are never exits
      // (3 − 2) ÷ 10.5 average heads.
      expect(cell(metricOf('workforce.net_growth_rate')!, d2, heads, events).value).toBe(9.5);
      // 11 on the first month-end, 10 of them still there on the last.
      expect(cell(metricOf('workforce.retention_rate')!, d2, heads, events).value).toBe(90.9);
      expect(cell(metricOf('workforce.early_turnover')!, d2, heads, events).value).toBe(50);
      expect(cell(metricOf('workforce.on_probation')!, d2, heads, [ev('a', 'probation'), { ...ev('a', 'probation'), day: '2025-04-30' }, ev('b', 'probation')]).value).toBe(1.5);
    });

    it('an exit is early when it comes within the first months', () => {
      expect(earlyExit('2025-01-15', '2025-07-14', 6)).toBe(true);
      expect(earlyExit('2025-01-15', '2025-07-15', 6)).toBe(false);
    });

    it('bands come from the company setting, with the defaults kept and bad values refused', () => {
      expect(bandNames(bandLimits(null, AGE_BANDS_DEFAULT), 'age')).toEqual(['Under 25', '25–34', '35–44', '45–54', '55 and over']);
      expect(ageBand('2001-06-30', '2026-06-30', bandLimits('30,40,50', AGE_BANDS_DEFAULT))).toBe('Under 30');
      expect(bandLimits('40,30', AGE_BANDS_DEFAULT)).toEqual([25, 35, 45, 55]);
      expect(bandNames(bandLimits(null, SERVICE_BANDS_DEFAULT), 'service')).toEqual(['Under 1 year', '1–3 years', '3–5 years', '5–10 years', '10 years and over']);
      expect(bandNames([0.5, 1, 2, 5], 'service')).toEqual(['Under 6 months', '6 months–1 year', '1–2 years', '2–5 years', '5 years and over']);
      expect(serviceBand('2023-06-01', '2026-05-31')).toBe('1–3 years');
      expect(serviceBand('2023-06-01', '2026-06-01')).toBe('3–5 years');
      expect(serviceBand(null, '2026-06-01')).toBeNull();
    });

    it('a leaving-reason split: each reason over the whole headcount, hidden under the minimum of leavers, with secondary suppression', () => {
      const heads = H(40);
      const reason = (n: number, r: string) => Array.from({ length: n }, (_, i) => ev(`${r}${i}`, 'employee', { department: 'd1', exit_reason: r }));
      const g = splitCells(metricOf('workforce.attrition_rate')!, 'exit_reason', d2, heads, [...reason(6, 'Pay'), ...reason(5, 'Manager'), ...reason(2, 'Health')], 5);
      // Health (2 leavers) is hidden, and the smallest shown one with it, so it cannot be worked out from the total.
      expect(g.find((x) => x.id === 'Health')!.hidden).toBe(true);
      expect(g.find((x) => x.id === 'Manager')!.hidden).toBe(true);
      const pay = g.find((x) => x.id === 'Pay')!;
      expect(pay.hidden ? null : [pay.value, pay.size]).toEqual([15, 6]); // 6 ÷ 40 × 100, sized by its 6 leavers
    });
  });
});
