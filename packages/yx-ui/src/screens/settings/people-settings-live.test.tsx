import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { SettingsPageScreen, type LiveSettingsPage } from './settings-screens';
import { SETTINGS_GROUPS } from './settings-groups';
import { PAY_SETTINGS, PEOPLE_SETTINGS, TIME_SETTINGS, timeSettingsChanges, timeSettingsListChanges, timeSettingsPage, type TimeSettingsData } from './time-settings-live';
import { TIME_REGISTRY_SAMPLE } from './time-settings-sample';
import { allSettings, clearanceItemCheck, exitReasonCheck } from './settings-logic';
import { RETIRED_PAGE_KEYS } from './retired-page-keys';
// S-7 moved the old Company rules, Access and privacy and Payroll rules settings onto drawn pages; these counts are the ones that had no screen at all.
const MOVED = new Set(Object.values(RETIRED_PAGE_KEYS).flat());
const unmoved = (keys: string[]) => keys.filter((k) => !MOVED.has(k));

// Settings S-4 (answers 1323, 1324): 2.7 Exit & lifecycle policies and 2.10 Audit & data retention with the company's
// settings that had no screen. Positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const pageOf = (id: string) => SETTINGS_GROUPS.flatMap((g) => g.pages).find((p) => p.id === id)!;
const LIMITS = { 'audit.retention_years': { min: 8, act: 'Companies (Accounts) Rules, 2014 r.3(1) with the Companies Act, 2013 s.128(5)' } };
const DATA: TimeSettingsData = { registry: TIME_REGISTRY_SAMPLE, company: { 'retirement.age': '60' }, elsewhere: { 'retirement.age': 1 }, limits: LIMITS, canEdit: true, canGuard: true, lastChange: null };
const page = (id: string, data = DATA) => timeSettingsPage(pageOf(id), data, new Set());
const show = (id: string, over: Partial<LiveSettingsPage> = {}, data = DATA) =>
  render(
    <ToastProvider>
      <SettingsPageScreen groups={SETTINGS_GROUPS} pageId={id} live={{ page: page(id, data), canEdit: data.canEdit, lastChange: null, onSave: vi.fn().mockResolvedValue(undefined), ...over }} />
    </ToastProvider>,
  );

describe('People settings (S-4): every hidden setting has a field', () => {
  it('the 15 lifecycle and audit settings that had no screen each sit on one drawn page, marked Starter default', () => {
    // 2.4 (S-6) holds new approval settings, not lifecycle ones that had no screen.
    const S4 = Object.fromEntries(Object.entries(PEOPLE_SETTINGS).filter(([id]) => id !== '2.4'));
    const keys = unmoved(Object.values(S4).flatMap((p) => p.settings.map((s) => s.key)));
    expect(keys).toHaveLength(51); // 3246 experience letter days (2.7). 3316 (1) metric alerts and 3317 (2) idle job days (2.2), 3315 (1), (3) and 3317 (1) early turnover months, age and service bands, the regrettable split (2.2), 3300 (1) the five pause settings (2.7), 3300 (10) the private locker and its space (2.2), 3300 (2) the code's number width and location code (1.5), 3308 (1) death confirmation, (2) exit reasons, (4) clearance list, (6) HR-recorded resignations, (7) exit notices, 3323 (2) last working day on a holiday (2.7). W-013 F-2: 2.10's sign-in history. DSAR part 1: 2.2's five data request settings (3164-3173). Report builder part 1: 2.2's minimum group for metrics (3074). T2-F 79: 2.2 Home page who may personalise. IT assets: 2.8's acknowledgement and recovery settings (2712), the warranty and contract alerts (2714), the licence alert (2718), bookings (2715)
    const all = [...keys, ...Object.values(TIME_SETTINGS).flatMap((p) => p.settings.map((s) => s.key)), ...Object.values(PAY_SETTINGS).flatMap((p) => p.settings.map((s) => s.key))];
    expect(new Set(all).size).toBe(all.length);
    for (const [id, spec] of Object.entries(S4)) {
      const fields = allSettings(page(id));
      for (const s of spec.settings.filter((x) => !MOVED.has(x.key))) expect([s.key, fields.find((d) => d.key === s.key)?.starter]).toEqual([s.key, DATA.company[s.key] === undefined]);
    }
  });

  it('3308 (4): the clearance list shows item, owner team and due days; a wrong team or day is flagged; rows save back as item:team:days', () => {
    const f = allSettings(page('2.7')).find((d) => d.key === 'exit.clearance.items')!;
    expect(f).toMatchObject({ kind: 'list', columns: ['Item', 'Owner team', 'Due (days after the last working day)'] });
    expect((f as { rows: string[][] }).rows[1]).toEqual(['Accounts closed; devices and data handed back', 'IT', '0']);
    expect(clearanceItemCheck([['Laptop', 'IT', '-2'], ['Keys', 'Security', '0'], ['Advance', 'Finance', 'soon']]).map((c) => [c.ok, c.text])).toEqual([[true, 'Due 2 days before the last working day'], [false, 'Owner team is Manager, IT, Admin, Finance or HR'], [false, 'Due is a whole number of days, -90 to 180']]);
    expect(timeSettingsListChanges({ 'exit.clearance.items': [['Laptop: returned', 'IT', '-2'], ['Keys, card', 'Admin', '0']] }, DATA)).toEqual([{ key: 'exit.clearance.items', value: 'Laptop returned:IT:-2,Keys card:Admin:0' }]);
  });
  it('3300 (1): pausing an employee is off by default; reasons, pay, credits and sign-in sit with it on 2.7', () => {
    const f = (k: string) => allSettings(page('2.7')).find((d) => d.key === k);
    expect(f('people.pause.enabled')).toMatchObject({ kind: 'toggle', value: false });
    for (const k of ['people.pause.reasons', 'people.pause.pay', 'people.pause.accrues', 'people.pause.access']) expect(f(k)).toBeDefined();
  });
  it('3308 (7): exit notices are one on/off switch in Notice and resignation, on by default', () => {
    const f = allSettings(page('2.7')).find((d) => d.key === 'exit.notices')!;
    expect(f).toMatchObject({ kind: 'toggle', value: true });
    // 3308 (6): recording a resignation received by email or on paper is off by default.
    expect(allSettings(page('2.7')).find((d) => d.key === 'exit.resignation.hr_recorded')).toMatchObject({ kind: 'toggle', value: false });
    // 3308 (1): a second HR person confirming a death is off by default.
    expect(allSettings(page('2.7')).find((d) => d.key === 'exit.death.confirm')).toMatchObject({ kind: 'toggle', value: false });
  });
  it('3308 (2): exit reasons show as a table of reason and voluntary or involuntary; a row without a mark is flagged; rows save back in order', () => {
    const f = allSettings(page('2.7')).find((d) => d.key === 'exit.reasons')!;
    expect(f).toMatchObject({ kind: 'list', columns: ['Reason', 'Voluntary or involuntary'] });
    expect((f as { rows: string[][] }).rows[0]).toEqual(['A better opportunity', 'voluntary']);
    expect((f as { rows: string[][] }).rows).toHaveLength(10);
    expect(exitReasonCheck([['Own business', 'Voluntary'], ['Misconduct', 'sometimes']]).map((c) => c.ok)).toEqual([true, false]);
    expect(timeSettingsListChanges({ 'exit.reasons': [['Misconduct', 'Involuntary'], ['Own, business', 'voluntary'], ['', 'voluntary']] }, DATA)).toEqual([{ key: 'exit.reasons', value: 'Misconduct:Involuntary,Own business:voluntary' }]);
  });

  it('notice periods and the absconding timeline read as words; a dated setting says it applies from today; the retired Company rules page is no longer linked (S-7)', () => {
    const f = (key: string) => allSettings(page('2.7')).find((d) => d.key === key)!;
    expect(f('exit.notice.confirmed')).toMatchObject({ value: '30d', optionLabels: expect.objectContaining({ '30d': '30 days', '1m': '1 month', '3m': '3 months' }), helper: expect.stringMatching(/applies from today/) });
    expect(f('absconding.days').optionLabels).toMatchObject({ '3,7,14,21': 'Hold after 3 days, notices at 7 and 14, abandonment at 21' });
    expect(f('retirement.age')).toMatchObject({ value: '60', starter: false, scope: 'Company · own value at 1 place (Company rules)' });
    expect(f('exit.lwd.non_working')).toMatchObject({ value: 'previous', optionLabels: { keep: 'Keep as is', previous: 'Previous working day', next: 'Next working day' } });
    expect(page('2.7').related ?? []).toEqual([]);
    expect(allSettings(page('2.10')).find((d) => d.key === 'audit.retention_years')!.legal).toEqual({ value: 8, kind: 'min', statute: LIMITS['audit.retention_years'].act });
  });

  it('sign-in history (W-013 F-2) sits on 2.10, offers a year or more only, and is locked without the access key', () => {
    const f = allSettings(page('2.10')).find((d) => d.key === 'auth.sign_in_history.keep_days')!;
    expect(f).toMatchObject({ value: '365', starter: true });
    expect(f.options).toEqual(['365', '730', '1095', '1825', '2555']);
    // Negative: nothing under a year is offered, and only the access admin may change it.
    expect((f.options ?? []).some((o) => Number(o) < 365)).toBe(false);
    expect(allSettings(page('2.10', { ...DATA, canGuard: false })).find((d) => d.key === 'auth.sign_in_history.keep_days')!.locked).toMatch(/manages access/);
  });

  it('a change saves with its stored value', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    show('2.7', { onSave });
    await screen.findByRole('heading', { name: 'Rehire' });
    await ue.click(screen.getByRole('combobox', { name: /Rehire: leave balance/ }));
    await ue.click(screen.getByRole('option', { name: 'Carry' }));
    await ue.click(screen.getAllByRole('button', { name: 'Save changes' })[0]!);
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(timeSettingsChanges(onSave.mock.calls[0]![0], DATA)).toEqual([{ key: 'rehire.leave', value: 'carry' }]);
  });

  it('negative: the audit log length is locked without the access key; without HR\'s settings key the page is view only', () => {
    expect(allSettings(page('2.10', { ...DATA, canGuard: false })).find((d) => d.key === 'audit.retention_years')!.locked).toMatch(/manages access/);
    show('2.7', {}, { ...DATA, canEdit: false });
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });
});
