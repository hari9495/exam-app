import type { ApprovalTask } from '@yukthix/ui/desk';
import type { TeamLeaveHome } from '@yukthix/ui/time';
import { comingUp, employeeStats, financeHome, hiringHome, homePay, homeWidgets, inboxActions, managerHome, myTasks } from './yx-home';

describe('hiringHome (recruiter Home)', () => {
  const now = new Date('2026-10-19T06:00:00Z');

  it('turns each hiring row into an action that opens its hiring page', () => {
    const { actions } = hiringHome(
      {
        scorecardsDue: [{ interviewId: 'iv1', candidate: 'Ananya', job: 'Quality Analyst', endedAt: '2026-10-17T08:00:00Z' }],
        offers: [
          { offerId: 'o1', entryId: 'e1', jobId: 'j1', candidate: 'Farhan', job: 'Plant Engineer', status: 'pending_approval', action: 'approve' },
          { offerId: 'o2', entryId: 'e2', jobId: 'j1', candidate: 'Priya', job: 'Plant Engineer', status: 'approved', action: 'send' },
        ],
        waiting: [{ entryId: 'e3', jobId: 'j2', candidate: 'Rohit', job: 'Sales', stage: 'Screened', since: '2026-10-07T06:00:00Z' }],
      },
      now,
    );
    expect(actions.map((a) => [a.title, a.href])).toEqual([
      ['Write your scorecard · Quality Analyst', '/yx/hiring/interviews/iv1'],
      ['Approve the offer · Plant Engineer', '/yx/hiring/jobs/j1/pipeline?entry=e1'],
      ['Send the offer · Plant Engineer', '/yx/hiring/jobs/j1/pipeline?entry=e2'],
      ['12 days in Screened · Sales', '/yx/hiring/jobs/j2/pipeline?entry=e3'],
    ]);
    expect(actions[2].note).toBe('Approved, not sent yet');
  });

  it('keeps jobs and counts out when the API left them out (a panellist)', () => {
    const { view } = hiringHome({ interviewsToday: [], scorecardsDue: [], offers: [] }, now);
    expect(view).toEqual({ interviewsToday: [], interviewsHref: '/yx/hiring/interviews', jobsHref: '/yx/hiring/jobs' });
    expect(hiringHome(undefined, now)).toEqual({ actions: [] });
  });
});


describe('HR home (parity with PLT-02 HR)', () => {
  it('makes the four designed cards, with last month only when on record, and words a month with no run', () => {
    const { stats, due, moves } = homeWidgets(
      {
        month: '2026-10',
        attendanceExceptions: 27,
        notReadyForPayroll: { notReady: 0, people: 0, runId: null, noRun: true },
        openCases: 9,
        joining: 7,
        previous: { month: '2026-09', attendanceExceptions: 41, joining: 4 },
        contractsEnding: { count: 2, lastOn: '2026-10-31' },
        joiners: [{ id: 'j', name: 'Rohan Shetty', on: '2026-10-22', department: 'Sales', location: 'Chennai', openTasks: 3, pendingTasks: ['Issue laptop', 'Create email'] }],
        leavers: [{ id: 'l', name: 'Rahul Verma', on: '2026-10-21', clearanceOpen: 1, pendingClearance: ['it'] }],
      },
      '2026-10-19',
    );
    expect(stats!.map((s) => [s.label, s.value, s.previous, s.previousLabel, s.empty])).toEqual([
      ['Attendance exceptions', 27, 41, 'September', undefined],
      ['Not ready for payroll', 0, undefined, undefined, 'No payroll run for October yet'],
      ['Open cases', 9, undefined, undefined, undefined],
      ['Joining in October', 7, 4, 'September', undefined],
    ]);
    expect(due!.map((d) => d.text)).toEqual(['Fixed-term contracts ending by 31 Oct · 2 people']);
    expect(moves!.map((m) => m.badges.map((b) => b.label))).toEqual([['Issue laptop: pending', 'Create email: pending', '1 more pending'], ['IT clearance pending']]);
  });
});

describe('Employee home (parity with PLT-02 employee)', () => {
  const day = (on: string, status: string, late = 0) => ({ on, status, leavePart: null, workedMinutes: null, lateMinutes: late, regularised: false }) as never;
  const att = (today: string, days: never[]) => ({ today, days }) as never;
  it('counts days present and late marks to today, against last month only when the person was on record', () => {
    const now = att('2026-10-19', [day('2026-10-15', 'present', 12), day('2026-10-16', 'present'), day('2026-10-17', 'weekly_off'), day('2026-10-20', 'present')]);
    const s = employeeStats({ now, before: att('2026-09-30', [day('2026-09-01', 'present'), day('2026-09-30', 'present')]), waiting: 1 });
    expect(s.map((x) => [x.label, x.value, x.previous ?? null])).toEqual([
      ['Days present in October', 2, 2],
      ['Late marks this month', 1, 0],
      ['Requests pending', 1, null],
    ]);
    // A lone leave day at the end of last month is not a month on record.
    expect(employeeStats({ now, before: att('2026-09-30', [day('2026-09-30', 'leave')]) }).every((x) => x.previous === undefined)).toBe(true);
  });

  it('shows net pay only when the company turned it on, with last month when there is one', () => {
    expect(homePay(undefined)).toBeUndefined();
    expect(homePay({ shown: false })).toBeUndefined();
    expect(homePay({ shown: true, latest: null, previous: null })).toEqual({ label: 'Net pay', value: null, href: '/yx/me/payslips' });
    expect(homePay({ shown: true, latest: { id: 's', month: '2026-09', net: '86420.00' }, previous: { month: '2026-08', net: '84900.00' } })).toEqual({ label: 'Net pay, September', value: 86420, previous: 84900, previousLabel: 'August', href: '/yx/me/payslips' });
  });

  it('lists the self-review, feedback and checklist tasks, and what is coming up', () => {
    expect(myTasks({ checklist: [{ id: 't', title: 'Upload PAN', dueOn: '2026-10-22' }], feedback: [{ id: 'f', employee: 'Meera', dueOn: null, open: true, done: false }], reviews: [{ id: 'r', cycle: 'H1 2026', next: { stage: 'self', dueOn: '2026-10-25' } }] })!.map((t) => t.text)).toEqual(['Write your self-review for H1 2026 by 25 Oct', 'Give feedback on Meera', 'Upload PAN by 22 Oct']);
    expect(comingUp([{ id: 'b', name: 'Arjun Mehta', kind: 'birthday', on: '2026-10-19' }], [{ id: 'h', on: '2026-10-20', name: 'Vijayadashami', kind: 'festival' }, { id: 'o', on: '2026-10-21', name: 'Optional', kind: 'optional' }], '2026-10-19')!.map((x) => `${x.name}: ${x.text}`)).toEqual(['Arjun Mehta: Birthday today', 'Vijayadashami: Holiday · 20 Oct 2026']);
  });
});

describe('Manager home (parity with PLT-02 manager)', () => {
  it("builds team today, who's off and late check-ins against last week", () => {
    const person = (id: string, days: { on: string; status: string; lateMinutes?: number; firstIn?: string | null }[]) => ({ id, name: id, code: null, location: '', me: false, mode: 'punch', missingPunchEffect: 'none', days: days.map((d) => ({ leavePart: null, workedMinutes: null, regularised: false, lateMinutes: null, ...d })) });
    const m = managerHome({
      today: '2026-10-21',
      muster: { month: '2026-10', from: '2026-10-01', to: '2026-10-31', scope: 'team', people: [person('Sanjay', [{ on: '2026-10-21', status: 'missing_in' }]), person('Meera', [{ on: '2026-10-21', status: 'leave' }]), person('Kavya', [{ on: '2026-10-20', status: 'present', lateMinutes: 15 }, { on: '2026-10-13', status: 'present', lateMinutes: 5 }, { on: '2026-10-14', status: 'present', lateMinutes: 5 }, { on: '2026-10-21', status: 'present' }])] } as never,
      calendar: { from: '2026-10-19', to: '2026-10-25', scope: 'team', people: [{ id: 'm', name: 'Meera', code: null, me: false, holidays: [], days: [{ on: '2026-10-21', part: 'full', status: 'approved', code: 'CL', colour: 'green', name: 'Casual leave' }] }] } as never,
    });
    // Keka ideas: the team card comes from /time/team-today (direct reports only), not from the muster.
    expect(m.team).toBeUndefined();
    const withToday = managerHome({ today: '2026-10-21', teamToday: { date: '2026-10-21', people: [{ id: 'a', name: 'Anu', state: 'not_in', lateMinutes: null, reminded: true }, { id: 'b', name: 'Meera', state: 'leave', lateMinutes: null, reminded: false }, { id: 'c', name: 'Kavya', state: 'late', lateMinutes: 22, reminded: false }, { id: 'd', name: 'Vikram', state: 'on_duty', lateMinutes: null, reminded: false }, { id: 'e', name: 'Ravi', state: 'in', lateMinutes: null, reminded: false }] } });
    expect(withToday.team?.total).toBe(5);
    expect(withToday.team?.groups.map((g) => [g.key, g.people.map((p) => p.name)])).toEqual([['leave', ['Meera']], ['not_in', ['Anu']], ['late', ['Kavya']], ['away', ['Vikram']]]);
    expect(withToday.team?.groups[1]!.people[0]).toMatchObject({ nudge: true, reminded: true });
    expect(withToday.team?.groups[2]!.people[0]!.secondary).toBe('22 minutes late');
    // Negative: nobody reporting to me today, no card.
    expect(managerHome({ today: '2026-10-21', teamToday: { date: '2026-10-21', people: [] } }).team).toBeUndefined();
    expect(m.off).toEqual([{ day: 'Wed 21 · today', who: 'Meera' }]);
    expect(m.stats?.[0]).toMatchObject({ label: 'Late check-ins this week', value: 1, previous: 2, previousLabel: 'last week' });
  });
});

describe('Finance home (parity with PLT-02 finance)', () => {
  const run = { entity: 'Kaveri Foods Pvt Ltd', preparedBy: 'Anita Desai', preparedByMe: false, requestId: 'wf1', approveNow: false };
  const due = (month: string, pf: string, esi: string, tds: string, status = 'not_generated') => ({
    entity: 'Kaveri Foods Pvt Ltd', entityId: 'le1', month, today: '2026-09-29',
    cards: [
      { statute: 'IN.PF', state: null, label: 'PF', amount: pf, dueOn: `${month === '2026-09' ? '2026-10' : '2026-09'}-15`, status, late: false },
      { statute: 'IN.ESI', state: null, label: 'ESI', amount: esi, dueOn: `${month === '2026-09' ? '2026-10' : '2026-09'}-15`, status, late: false },
      { statute: 'IN.PT', state: 'IN-KA', label: 'PT', amount: '49800.00', dueOn: null, status, late: false },
    ],
    tds: { amount: tds, dueOn: `${month === '2026-09' ? '2026-10' : '2026-09'}-07`, challanStatus: 'draft', late: false },
  });

  it('makes the four money cards against last month, the money going out and the action rows', () => {
    const f = financeHome(
      {
        runs: [
          { ...run, id: 'r8', month: '2026-08', status: 'paid', people: 245, net: '17985200.00', payOn: '2026-08-31' },
          { ...run, id: 'r9', month: '2026-09', status: 'submitted', people: 248, net: '18240500.00', payOn: '2026-09-30', approveNow: true, preparedRole: 'Payroll executive', submittedOn: '2026-09-27T20:00:00Z', variance: { flagged: 3, threshold: '20' } },
        ],
        claims: { count: 23, amount: '184250.00', previous: 162300, batches: [{ id: 'b1', rows: 23, total: '184250.00', payOn: '2026-10-01', madeBy: 'Kiran Joshi', madeByMe: false }] },
        dues: [due('2026-08', '2370000.00', '561000.00', '1455000.00', 'filed'), due('2026-09', '2412100.00', '556300.00', '1482600.00')],
      },
      '2026-09',
      '2026-09-29',
    );
    expect(f.stats!.map((s) => [s.label, s.value, s.previous, s.previousLabel, s.empty, s.drill.label])).toEqual([
      ['Claims approved, to pay', 184250, 162300, 'August', undefined, 'View 23 claims'],
      ['September net payroll', 18240500, 17985200, 'August', undefined, 'Open run for approval'],
      ['PF and ESI due 15 Oct', 2968400, 2931000, 'August', undefined, 'View challans'],
      ['TDS to deposit by 7 Oct', 1482600, 1455000, 'August', undefined, 'View TDS'],
    ]);
    expect(f.moneyOut!.map((r) => [r.date, r.what, r.amount, r.status, r.action])).toEqual([
      ['30 Sep', 'September salaries', 18240500, 'Waiting for your approval', 'Open run'],
      ['1 Oct', 'Expense claims payout · 23 claims', 184250, 'File ready', 'Release'],
      ['7 Oct', 'TDS on salaries', 1482600, 'Challan ready', 'Pay'],
      ['15 Oct', 'Provident Fund', 2412100, 'Challan not generated', 'Generate challan'],
      ['15 Oct', 'ESI', 556300, 'Challan not generated', 'Generate challan'],
    ]);
    expect(f.actions.map((a) => [a.title, a.who, a.note, a.href])).toEqual([
      ['Approve September payroll · 248 employees · ₹1,82,40,500 net', 'Anita Desai', 'Prepared by Anita Desai, so you can approve it', '/yx/payroll/runs/r9'],
      ['Release claims payout file · 23 claims', 'Kiran Joshi', undefined, '/yx/expenses/to-pay'],
    ]);
    expect(f.replaces).toEqual(['wf1']);
    // Prepared late on 27 Sep (UTC) is 28 Sep in India; net up 1.4% on August.
    expect({ ...f.approval, changePct: f.approval!.changePct!.toFixed(1) }).toEqual({ month: 'September', preparedBy: 'Anita Desai', role: 'Payroll executive', on: '28 Sep', previousMonth: 'August', changePct: '1.4', flagged: 3, threshold: '20', href: '/yx/payroll/runs/r9' });
  });

  it('words a month with nothing yet and leaves out what the API left out', () => {
    const f = financeHome({ runs: [], dues: [due('2026-10', '0.00', '0.00', '0.00')] }, '2026-10', '2026-10-20');
    expect(f.stats!.map((s) => [s.id, s.empty])).toEqual([
      ['net', 'No payroll run for October yet'],
      ['pf', 'Nothing due for October yet'],
      ['tds', 'Nothing due for October yet'],
    ]);
    expect(f.moneyOut).toEqual([]);
    expect(financeHome(undefined, '2026-10', '2026-10-20')).toEqual({ actions: [], replaces: [] });
    // A payout file the person made is not theirs to release; a run still being calculated has no amount yet.
    const g = financeHome(
      { runs: [{ ...run, id: 'r10', month: '2026-10', status: 'draft', people: null, net: null, payOn: '2026-10-31' }], claims: { count: 0, amount: '0.00', batches: [{ id: 'b2', rows: 2, total: '900.00', payOn: '2026-10-21', madeBy: 'Suresh Pillai', madeByMe: true }] } },
      '2026-10',
      '2026-10-20',
    );
    expect(g.actions).toEqual([]);
    expect(g.stats!.map((s) => s.empty)).toEqual(['No approved claims waiting', 'October payroll is not calculated yet']);
    expect(g.moneyOut!.map((r) => [r.what, r.amount, r.status, r.action])).toEqual([
      ['Expense claims payout · 2 claims', 900, 'File ready', 'Open'],
      ['October salaries', null, 'Being prepared', 'Open run'],
    ]);
  });

  it('answer 3314: a run past the wage deadline says so on its money-out row; on time it does not', () => {
    const rows = (wageDeadline: { due: string; late: boolean } | null) =>
      financeHome({ runs: [{ ...run, id: 'r11', month: '2026-10', status: 'approved', people: 10, net: '500000.00', payOn: '2026-11-09', wageDeadline }] }, '2026-10', '2026-11-02').moneyOut!.map((r) => [r.status, r.tone]);
    expect(rows({ due: '2026-11-07', late: true })).toEqual([['Past the wage deadline (7 Nov) · Approved, not paid yet', 'danger']]);
    expect(rows({ due: '2026-11-10', late: false })).toEqual([['Approved, not paid yet', 'success']]);
    expect(rows(null)).toEqual([['Approved, not paid yet', 'success']]);
  });
});

describe('inboxActions (Home "Needs your action", 5 Nov 2026)', () => {
  const task = (over: Partial<ApprovalTask>): ApprovalTask => ({ taskId: 't1', requestId: 'r1', type: 'Leave', title: 'Rahul Sharma: Earned leave, 1–2 Oct (2 days)', summary: [], requester: 'Rahul Sharma', raisedBy: null, onBehalfOf: null, person: 'Rahul Sharma', step: { index: 1, of: 1, name: 'Manager', need: 1, approvers: 1 }, dueAt: '2026-09-30T12:00:00Z', submittedAt: '2026-09-28T05:00:00Z', decideAt: null, quickApprove: true, ...over });
  const team = (others: number): TeamLeaveHome => ({ today: '2026-09-29', otherWaiting: 0, away: [], waiting: [{ id: 'l1', taskId: 't1', employeeId: 'e1', name: 'Rahul Sharma', type: 'Earned leave', from: '2026-10-01', to: '2026-10-02', fromHalf: 'full', toHalf: 'full', days: 2, certificate: 'none', sent: '2026-09-28T05:00:00Z', others: Array.from({ length: others }, (_, i) => ({ name: `P${i}`, type: 'Casual leave' })) }] });

  it('takes the name out of the title when the person line shows it, and keeps the due date', () => {
    const [row] = inboxActions([task({})]);
    expect(row).toMatchObject({ id: 't1', title: 'Earned leave, 1–2 Oct (2 days)', who: 'Rahul Sharma', kind: 'approve', due: new Date('2026-09-30T12:00:00Z') });
    expect(inboxActions([task({ title: 'Rahul Sharma: work from home on 3 Nov', type: 'Work from home' })])[0].title).toBe('Work from home on 3 Nov');
  });

  it('keeps the name in the title when there is no person line', () => {
    expect(inboxActions([task({ person: '', requester: '', title: 'Rahul Sharma: Earned leave' })])[0]).toMatchObject({ title: 'Rahul Sharma: Earned leave', who: '' });
  });

  it('offers Approve only where the API marks the type simple, never one decided on its own page', () => {
    expect(inboxActions([task({ quickApprove: false, type: 'Expense claim' })])[0].kind).toBe('review');
    expect(inboxActions([task({ quickApprove: undefined })])[0].kind).toBe('review');
    expect(inboxActions([task({ decideAt: '/yx/payroll/runs' })])[0].kind).toBe('review');
    expect(inboxActions([task({ dueAt: null })])[0].due).toBeUndefined();
  });

  it('notes: the type note from the API, else others off in the own team; none when nobody else is off', () => {
    expect(inboxActions([task({ note: 'Over the policy limit, so it needs a full review' })])[0].note).toBe('Over the policy limit, so it needs a full review');
    expect(inboxActions([task({})], team(2))[0].note).toBe('2 others off these days');
    expect(inboxActions([task({})], team(1))[0].note).toBe('1 other off these days');
    expect(inboxActions([task({})], team(0))[0].note).toBeUndefined();
    // A task not in the approver's own team (a delegate's or HR's) gets no note.
    expect(inboxActions([task({ taskId: 't9' })], team(3))[0].note).toBeUndefined();
  });
});

describe('Finance home: payroll cost vs budget', () => {
  it('turns the six months into chart points, with the budget link only for someone who sets it', () => {
    const cost = { canSetBudget: true, months: [{ month: '2026-08', cost: '21280000.00', budget: '21400000.00' }, { month: '2026-09', cost: null, budget: '21400000.00' }] };
    expect(financeHome({ cost }, '2026-09', '2026-09-29').trend).toEqual({
      months: [{ label: 'Aug', name: 'August', cost: 21280000, budget: 21400000 }, { label: 'Sep', name: 'September', cost: null, budget: 21400000 }],
      budgetHref: '/yx/payroll/budget',
    });
    expect(financeHome({ cost: { ...cost, canSetBudget: false } }, '2026-09', '2026-09-29').trend).not.toHaveProperty('budgetHref');
    expect(financeHome({ runs: [] }, '2026-09', '2026-09-29').trend).toBeUndefined();
  });
});
