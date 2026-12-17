import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { SettingsPageScreen, type LiveSettingsPage } from './settings-screens';
import { SETTINGS_GROUPS } from './settings-groups';
import { TIME_SETTINGS, timeSettingsChanges, timeSettingsPage, type TimeSettingsData } from './time-settings-live';
import { TIME_REGISTRY_SAMPLE } from './time-settings-sample';
import { allSettings } from './settings-logic';
import { projectSettingsPage } from './projects-live';
import { RETIRED_PAGE_KEYS } from './retired-page-keys';
// S-7 moved the old Company rules, Access and privacy and Payroll rules settings onto drawn pages; these counts are the ones that had no screen at all.
const MOVED = new Set(Object.values(RETIRED_PAGE_KEYS).flat());
const unmoved = (keys: string[]) => keys.filter((k) => !MOVED.has(k));

// Settings S-2 (answers 1323, 1324): the drawn Time & Leave pages with the company's settings. Positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const pageOf = (id: string) => SETTINGS_GROUPS.flatMap((g) => g.pages).find((p) => p.id === id)!;
const LIMITS = { 'roster.max_weekly_hours': { max: 48, act: 'Factories Act, 1948 s.51' }, 'roster.min_weekly_offs': { min: 1, act: 'Factories Act, 1948 s.52' } };
const DATA: TimeSettingsData = { registry: TIME_REGISTRY_SAMPLE, company: { 'attendance.wfh_monthly_limit': '6' }, elsewhere: { 'roster.max_daily_hours': 2 }, limits: LIMITS, canEdit: true, canGuard: false, lastChange: null };
const ALL_LINKS = new Set(Object.values(TIME_SETTINGS).flatMap((p) => p.links));
const show = (id: string, over: Partial<LiveSettingsPage> = {}, data = DATA) =>
  render(
    <ToastProvider>
      <SettingsPageScreen groups={SETTINGS_GROUPS} pageId={id} live={{ page: timeSettingsPage(pageOf(id), data, ALL_LINKS), canEdit: data.canEdit, lastChange: null, onSave: vi.fn().mockResolvedValue(undefined), ...over }} />
    </ToastProvider>,
  );

describe('Leave law (answer 3233)', () => {
  const law = (company: Record<string, string>) => allSettings(timeSettingsPage(pageOf('3.6'), { ...DATA, company }, ALL_LINKS)).find((d) => d.key === 'leave.earned_law')!;
  it('the OSH Code is the starter value, with no warning', () => {
    expect(law({})).toMatchObject({ value: 'osh', starter: true });
    expect(law({}).warning).toBeUndefined();
  });
  it('negative: the old Factories Act rule shows a warning that it may not meet current law', () => {
    expect(law({ 'leave.earned_law': 'factories' })).toMatchObject({ value: 'factories', starter: false, warning: expect.stringMatching(/may not meet current law/) });
  });
});

describe('Leave answers 3251-3259: each policy has a starter value and an HR choice', () => {
  const on = (page: string, key: string, company: Record<string, string> = {}) => allSettings(timeSettingsPage(pageOf(page), { ...DATA, company }, ALL_LINKS)).find((d) => d.key === key)!;
  it('starters: leave first for the late penalty, absent days stay loss of pay, 30 days back, no joiner cut-off, email approval on', () => {
    expect(on('3.5', 'attendance.late_penalty_takes')).toMatchObject({ value: 'leave_first', starter: true });
    expect(on('3.6', 'leave.absent_to_leave')).toMatchObject({ value: 'lop', starter: true });
    expect(on('3.6', 'leave.backdated_days')).toMatchObject({ value: '30', starter: true });
    expect(on('3.6', 'leave.joiner_cutoff_day')).toMatchObject({ value: 'off', starter: true });
    expect(on('3.6', 'leave.approve_from_email')).toMatchObject({ starter: true });
    expect(on('3.6', 'leave.deduct_order')).toMatchObject({ value: 'casual_first', starter: true });
    // Answer 3299 (a): the absence score is off until HR turns it on.
    expect(on('3.6', 'leave.bradford')).toMatchObject({ starter: true });
    expect(on('3.6', 'leave.bradford.warn_at')).toMatchObject({ value: '250', starter: true });
    // Answer 3311 (2): the period, 12 months unless HR changes it.
    expect(on('3.6', 'leave.bradford.period_days')).toMatchObject({ value: '365', starter: true });
  });
  it('negative: a company value is shown as the company\'s, not the starter', () => {
    expect(on('3.6', 'leave.backdated_days', { 'leave.backdated_days': '7' })).toMatchObject({ value: '7', starter: false });
    expect(on('3.5', 'attendance.late_penalty_takes', { 'attendance.late_penalty_takes': 'pay' })).toMatchObject({ value: 'pay', starter: false });
  });
});

describe('Time & Leave settings (S-2): every hidden setting has a field', () => {
  it('the 40 settings that had no screen each sit on exactly one drawn page, with the starter value marked', () => {
    const keys = unmoved(Object.values(TIME_SETTINGS).flatMap((p) => p.settings.map((s) => s.key)));
    // 48 here (batch A item 7 added the two hourly-permission settings on 3.5, A9 the office-or-remote day rule, batch C item 16
    // the five short-hours and breaks settings on 3.5, 2629 the block-leave next-year days, 2757 comp-off from the roster, 2759 the no-leave window, tier 3 item 88 the team average, 2748 the calendar link, the fire roll-call window on 3.1); 3.11's
    // one (timesheet.tool_suggestions) is on the Projects settings page.
    // 54 with answer 3233's earned-leave law; 60 with answers 3251, 3252, 3254, 3256, 3259 (and the deduct order).
    // 73 with absent-days alert; 72 with answers 3320 (2)'s availability notice and 3320 (3)'s giveaway (2); 69 with answers 3301 (1) / 3320 (1)'s punch reminders (2) and 3320 (4)'s auto clock-out; 66 with answer 3301 (2)'s named people; 65 with answer 3299 (f)'s late-night hours; 64 with answer 3299 (e)'s office hours; 63 with answer 3311 (2)'s absence-score period; 62 with answer 3299 (a)'s absence score and its warning number.
    // 79 with answer 3300 (4)'s shift from the check-in time; 78 with answer 3300 (3)'s shift allowance minimum hours; 77 with answer 3300 (5)'s weekly minimum and maximum (3); 74 with answer 3300 (6)'s hours on a holiday or leave day.
    expect(keys).toHaveLength(83); // 3347 (b) offline punch hours, device integrity, app lock and its minutes.
    expect(new Set(keys).size).toBe(83);
    expect(TIME_SETTINGS['3.11']).toBeUndefined();
    // The one 3.11 is Projects' page: its pre-fill switch is owned by the projects API since P-3 (answer 1409).
    const v = { 'projects.enabled': 'on', 'timesheet.tool_suggestions': 'off' };
    const projects = projectSettingsPage(pageOf('3.11'), { canEdit: true, values: v, defaults: v, choices: {}, lastChange: null });
    expect(allSettings(projects).find((d) => d.key === 'prj.prefill_enabled')).toMatchObject({ kind: 'toggle', value: false, starter: true });
    for (const [id, spec] of Object.entries(TIME_SETTINGS)) {
      const fields = allSettings(timeSettingsPage(pageOf(id), DATA, ALL_LINKS));
      for (const s of spec.settings.filter((x) => !MOVED.has(x.key))) {
        const f = fields.find((d) => d.key === s.key);
        expect([s.key, Boolean(f)]).toEqual([s.key, true]);
        expect([s.key, f!.starter]).toEqual([s.key, DATA.company[s.key] === undefined]);
      }
    }
  });

  it('values come in the shape of the field: toggles, several choices, months; a guarded one is locked without the access key', () => {
    const f = (id: string, key: string) => allSettings(timeSettingsPage(pageOf(id), DATA, ALL_LINKS)).find((d) => d.key === key)!;
    expect(f('3.5', 'attendance.wfh_same_day')).toMatchObject({ kind: 'toggle', value: true });
    expect(f('3.2', 'kiosk.methods')).toMatchObject({ kind: 'multiselect', value: ['pin', 'qr'] });
    expect(f('3.9', 'leave.year_start_month')).toMatchObject({ kind: 'select', value: '1', optionLabels: expect.objectContaining({ '4': 'April' }) });
    expect(f('3.5', 'attendance.wfh_monthly_limit')).toMatchObject({ value: '6', starter: false });
    // Answer 2757: comp-off from the roster is a switch, off until HR turns it on.
    expect(f('3.6', 'leave.comp_off.auto_from_roster')).toMatchObject({ kind: 'toggle', value: false, starter: true });
    expect(timeSettingsChanges({ 'leave.comp_off.auto_from_roster': true }, DATA)).toEqual([{ key: 'leave.comp_off.auto_from_roster', value: 'on' }]);
    expect(f('3.2', 'attendance.phone_binding').locked).toMatch(/manages access/);
    expect(allSettings(timeSettingsPage(pageOf('3.2'), { ...DATA, canGuard: true }, ALL_LINKS)).find((d) => d.key === 'attendance.phone_binding')!.locked).toBeUndefined();
    // Answer 2477: turning phone binding on asks to confirm first (the high-impact confirm and step-up).
    expect(f('3.2', 'attendance.phone_binding').sensitive).toBe(true);
    expect(f('3.2', 'kiosk.methods').sensitive).toBeUndefined();
    expect(f('3.3', 'roster.max_daily_hours').scope).toBe('Company · own value at 2 places (Company rules)');
    expect(timeSettingsChanges({ 'attendance.wfh_same_day': false, 'kiosk.methods': ['face', 'pin'], 'leave.year_start_month': '4' }, DATA)).toEqual([
      { key: 'attendance.wfh_same_day', value: 'off' },
      { key: 'kiosk.methods', value: 'face,pin' },
      { key: 'leave.year_start_month', value: '4' },
    ]);
  });

  it('the drawn editor links stay only where the viewer may open the editor', () => {
    const keys = (links: Set<string>) => allSettings(timeSettingsPage(pageOf('3.3'), DATA, links)).map((d) => d.key);
    expect(keys(ALL_LINKS)).toEqual(expect.arrayContaining(['shift.editor', 'roster.editor']));
    expect(keys(new Set())).not.toContain('shift.editor');
  });
});

describe('Time & Leave settings (S-2): legal limits (1324)', () => {
  it('the page shows the legal maximum and the Act, and refuses a value past it (field error, nothing saved)', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    show('3.3', { onSave });
    expect(screen.getByText('Legal maximum: 48 (Factories Act, 1948 s.51)')).toBeInTheDocument();
    await ue.click(screen.getByRole('combobox', { name: /Most hours of shifts in a week/ }));
    await ue.click(screen.getByRole('option', { name: '54' }));
    await ue.click(screen.getByRole('button', { name: 'Save changes' }));
    expect((await screen.findAllByText('Choose 48 or less. The law sets this maximum (Factories Act, 1948 s.51).')).length).toBeGreaterThan(0);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('a more generous value (45 hours a week) is saved', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    show('3.3', { onSave });
    await ue.click(screen.getByRole('combobox', { name: /Most hours of shifts in a week/ }));
    await ue.click(screen.getByRole('option', { name: '45' }));
    await ue.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(timeSettingsChanges(onSave.mock.calls[0]![0], DATA)).toEqual([{ key: 'roster.max_weekly_hours', value: '45' }]);
  });

  it('a floor: no weekly off is refused, naming the Act', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    show('3.4', { onSave });
    await ue.click(screen.getByRole('combobox', { name: /Weekly offs each week at least/ }));
    await ue.click(screen.getByRole('option', { name: '0' }));
    await ue.click(screen.getByRole('button', { name: 'Save changes' }));
    expect((await screen.findAllByText('Choose 1 or more. The law sets this minimum (Factories Act, 1948 s.52).')).length).toBeGreaterThan(0);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('negative: without the settings key the page is view only (no save)', () => {
    show('3.5', {}, { ...DATA, canEdit: false });
    expect(screen.getByText('View only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(within(document.body).getAllByText('Starter default').length).toBeGreaterThan(0);
  });
});
