import { describe, expect, it } from 'vitest';
import { SETTINGS_GROUPS } from './settings-groups';
import { MORE_SETTINGS, PAY_SETTINGS, PEOPLE_SETTINGS, TIME_SETTINGS, timeSettingsListChanges, timeSettingsPage, type RegistryDef, type TimeSettingsData } from './time-settings-live';
import { LIST_CHECKS } from './settings-logic';
import { allSettings } from './settings-logic';

// Settings S-8 (answer 1323): 4.8 Expenses & travel and 6.3 Performance show the company choices that had no screen.
const pageOf = (id: string) => SETTINGS_GROUPS.flatMap((g) => g.pages).find((p) => p.id === id)!;
const keysOf = (id: string) => MORE_SETTINGS[id]!.settings.map((s) => s.key);
const def = (values: string[], d: string): RegistryDef => ({ label: 'x', scopes: ['tenant'], dated: false, values, default: d }) as RegistryDef;
const data = (registry: Record<string, RegistryDef>, company: Record<string, string> = {}): TimeSettingsData => ({ registry, company, elsewhere: {}, limits: {}, canEdit: true, canGuard: false, lastChange: null });

describe('S-8: Expenses & travel (4.8) and Performance (6.3)', () => {
  it('the 32 expense and 31 performance choices each sit once on their page, and nowhere else', () => {
    expect(keysOf('4.8')).toHaveLength(32); // 3313 (3) bulk grid; 3313 (2) itemized bill; 3313 (1) budgets; 3303 (13) WhatsApp; 3303 (10) claim PDF; 3303 (7) petty cash; 3303 (12) per diem or actuals; 3303 (3) per diem from the trip; 3303 (5) saved-spend reminder; 3303 (11) forex mark-up; 3303 (6) trip notice (2); 3303 (2) trip dates; T2-B item 67 added the advances switch and the advance limit; 3305 (6) claims for people without a login; 3303 (1) withdraw after approval
    expect(keysOf('4.8').filter((k) => k === 'expense.claim.on_behalf')).toHaveLength(1);
    expect(keysOf('4.8').every((k) => k.startsWith('expense.'))).toBe(true);
    expect(keysOf('6.3')).toHaveLength(32); // 3306 (2) anonymity window; 3306 (10); 3306 (9); 3306 (8); 3306 (7); 3306 (6); 3306 (5); 3306 (2); 3306 (3); 3306 (1); batch F item 30: perf.goal.stale_days; T2-C item 72: the company guide (3)
    expect(keysOf('6.3').every((k) => k.startsWith('perf.'))).toBe(true);
    const all = [TIME_SETTINGS, PAY_SETTINGS, PEOPLE_SETTINGS, MORE_SETTINGS].flatMap((g) => Object.values(g).flatMap((p) => p.settings.map((s) => s.key)));
    expect(new Set(all).size).toBe(all.length);
  });

  it('a field shows the starter value; a changed one is not marked starter; the policy matrix link stays when it opens', () => {
    const reg = { 'expense.finance_audit': def(['off', 'flagged_only', 'all'], 'flagged_only'), 'expense.gst.capture': def(['off', 'on'], 'off') };
    const page = timeSettingsPage(pageOf('4.8'), data(reg, { 'expense.gst.capture': 'on' }), new Set(['exp.policy_matrix_editor']));
    const f = (k: string) => allSettings(page).find((d) => d.key === k)!;
    expect(f('expense.finance_audit')).toMatchObject({ kind: 'select', value: 'flagged_only', starter: true });
    expect(f('expense.gst.capture')).toMatchObject({ kind: 'toggle', value: true, starter: false });
    expect(f('exp.policy_matrix_editor')).toMatchObject({ kind: 'link' });
  });

  it('answer 3303 (4): the old-bill choice reads its finance-check and refused labels', () => {
    const reg = { 'expense.claim_window_days': { ...def(['60', 'refuse_60'], '60'), labels: { '60': '60 days: finance check', refuse_60: '60 days: refused' } } as RegistryDef };
    const f = allSettings(timeSettingsPage(pageOf('4.8'), data(reg, { 'expense.claim_window_days': 'refuse_60' }), new Set())).find((d) => d.key === 'expense.claim_window_days')!;
    expect(f).toMatchObject({ value: 'refuse_60', optionLabels: { '60': '60 days: finance check', refuse_60: '60 days: refused' } });
  });

  it('answer 3303 (5): the weekly saved-spend reminder is off unless the company picks "Every week"', () => {
    const reg = { 'expense.saved_items.reminder': { ...def(['off', 'weekly'], 'off'), labels: { off: 'Off', weekly: 'Every week' } } as RegistryDef };
    const f = (company: Record<string, string>) => allSettings(timeSettingsPage(pageOf('4.8'), data(reg, company), new Set())).find((d) => d.key === 'expense.saved_items.reminder')!;
    expect(f({})).toMatchObject({ value: 'off', starter: true });
    expect(f({ 'expense.saved_items.reminder': 'weekly' })).toMatchObject({ value: 'weekly', starter: false, optionLabels: { off: 'Off', weekly: 'Every week' } });
  });

  it('negative: a drawn sample field never shows live; a link the viewer cannot open is left out', () => {
    const reg = { 'perf.goal.approval': def(['manager', 'none'], 'manager') };
    const page = timeSettingsPage(pageOf('6.3'), data(reg), new Set());
    const keys = allSettings(page).map((d) => d.key);
    expect(keys).toEqual(['perf.goal.approval']);
    expect(keys).not.toContain('perf.scale');
    expect(keys).not.toContain('perf.templates');
  });

  it('5.4 Notifications: the email switch and the digest time, with the link to the wording editor', () => {
    // T2-E 51 (answer 2874): plus the six Home reminder kinds, each a company switch.
    expect(keysOf('5.4')).toEqual(['notify.email.enabled', 'notify.push.enabled', 'notify.email.default_cadence', 'notify.digest.time', 'home.reminders.tax_declarations', 'home.reminders.tax_proofs', 'home.reminders.tax_regime', 'home.reminders.review', 'home.reminders.survey', 'home.reminders.sent_back']);
    const reg = { 'notify.email.enabled': def(['on', 'off'], 'on'), 'notify.digest.time': def(['06:00', '07:00', '18:00'], '07:00') };
    const page = timeSettingsPage(pageOf('5.4'), data(reg), new Set(['ntf.templates']));
    const keys = allSettings(page).map((d) => d.key);
    expect(keys).toEqual(['notify.email.enabled', 'ntf.templates', 'notify.digest.time']);
    // Negative: the drawn quiet hours, WhatsApp and field-staff samples never show (those channels are not built).
    expect(keys.some((k) => k.startsWith('ntf.quiet') || k.startsWith('ntf.whatsapp') || k === 'ntf.field_staff')).toBe(false);
  });

  it('T2-C item 72 (answer 2845): the company guide is off by default and shows as the drawn Rating / Guide share table', () => {
    const shares = { label: 'x', scopes: ['tenant'], dated: false, values: [], text: { maxLength: 400 }, default: 'Outstanding:10,Meets:90' } as unknown as RegistryDef;
    const reg = { 'perf.calibration.default_guide': def(['off', 'on'], 'off'), 'perf.calibration.guide_shares': shares, 'perf.calibration.guide_tolerance': def(['5', '10'], '10') };
    const d = data(reg);
    const page = timeSettingsPage(pageOf('6.3'), d, new Set());
    const f = (k: string) => allSettings(page).find((x) => x.key === k)!;
    expect(f('perf.calibration.default_guide')).toMatchObject({ kind: 'toggle', value: false, starter: true });
    expect(f('perf.calibration.guide_shares')).toMatchObject({ kind: 'list', columns: ['Rating', 'Guide share'], rows: [['Outstanding', '10 %'], ['Meets', '90 %']] });
    expect(page.sections.find((s) => s.settings.some((x) => x.key === 'perf.calibration.guide_shares'))!.title).toBe('360° and calibration');
    // Saved back as rating:share pairs; a comma or colon in a name cannot break the list.
    expect(timeSettingsListChanges({ 'perf.calibration.guide_shares': [['Outstanding', '15 %'], ['Meets: core', '85'], ['', '']] }, d)).toEqual([{ key: 'perf.calibration.guide_shares', value: 'Outstanding:15,Meets core:85' }]);
    // Negative: shares that do not add up to 100 are flagged under the table (the API refuses them too).
    expect(LIST_CHECKS['perf.calibration.guide_shares']([['Outstanding', '15 %'], ['Meets', '80 %']])[0]).toMatchObject({ ok: false, text: 'Total 95 %, must be 100 %' });
    // The one-column lists keep working as before.
    const coll = { ...shares, default: '' } as RegistryDef;
    expect(timeSettingsListChanges({ 'asmt.bank.second_approver_collections': [['Maths'], ['Maths'], ['Hindi, 2']] }, data({ 'asmt.bank.second_approver_collections': coll }))).toEqual([{ key: 'asmt.bank.second_approver_collections', value: 'Maths,Hindi 2' }]);
  });
});
