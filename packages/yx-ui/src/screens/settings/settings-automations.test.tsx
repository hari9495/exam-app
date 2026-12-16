import { describe, expect, it } from 'vitest';
import { SETTINGS_GROUPS } from './settings-groups';
import { MORE_SETTINGS, timeSettingsChanges, timeSettingsPage, type RegistryDef, type TimeSettingsData } from './time-settings-live';
import { allSettings } from './settings-logic';

// Workflow runner part 5 (PLT-62): 1.8 Policies, rules & automations live. A company switches Draft with AI
// (workflow.ai_build) off here; the drawn links open the live rule and workflow pages; drawn toggles with no setting
// behind them yet are left out.
const page18 = SETTINGS_GROUPS.flatMap((g) => g.pages).find((p) => p.id === '1.8')!;
const reg: Record<string, RegistryDef> = {
  'workflow.ai_build': { label: 'Workflows: draft workflows with the company’s AI', scopes: ['tenant'], dated: false, values: ['on', 'off'], default: 'on' },
  'workflow.custom_buttons': { label: 'Workflows: show custom buttons on record pages', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
  'custom.webforms.enabled': { label: 'Web forms: public links and website embeds that send entries for HR to review', scopes: ['tenant'], dated: false, values: ['off', 'on'], default: 'off' },
};
const data = (company: Record<string, string> = {}): TimeSettingsData => ({ registry: reg, company, elsewhere: {}, limits: {}, canEdit: true, canGuard: false, lastChange: null });
const LINKS = new Set(['rules.automations', 'wfs.studio', 'rules.catalogue', 'wfs.gallery', 'wfs.custom_buttons', 'wfs.web_forms']);

describe('Settings 1.8: Draft with AI on the Policies, rules & automations page', () => {
  it('Draft with AI is a toggle in Workflow Studio, on by default (starter), off when the company switched it off', () => {
    expect(MORE_SETTINGS['1.8']!.settings.map((s) => s.key)).toEqual(['workflow.ai_build', 'workflow.custom_buttons', 'custom.webforms.enabled']);
    const on = timeSettingsPage(page18, data(), LINKS);
    const f = allSettings(on).find((d) => d.key === 'workflow.ai_build')!;
    expect(f).toMatchObject({ kind: 'toggle', value: true, starter: true });
    expect(on.sections.find((s) => s.settings.some((d) => d.key === 'workflow.ai_build'))?.title).toBe('Workflow Studio');
    // The live summary names only what the page holds (no rule approvals or limits yet).
    expect(on.summary).toMatch(/^Lookup tables, validation rules, automations and Workflow Studio/);
    const off = timeSettingsPage(page18, data({ 'workflow.ai_build': 'off' }), LINKS);
    expect(allSettings(off).find((d) => d.key === 'workflow.ai_build')).toMatchObject({ value: false, starter: false });
    // Saving the toggle off writes the company value the API reads.
    expect(timeSettingsChanges({ 'workflow.ai_build': false }, data())).toEqual([{ key: 'workflow.ai_build', value: 'off' }]);
  });

  it('the drawn links show only when the viewer may open them; drawn toggles with no setting yet are left out', () => {
    const keys = allSettings(timeSettingsPage(page18, data(), LINKS)).map((d) => d.key);
    expect(keys).toEqual(expect.arrayContaining(['rules.automations', 'wfs.studio', 'workflow.ai_build']));
    // Negative: links the viewer's menu lacks, links with no live page behind them (the rule catalogue, the template
    // gallery: desk walk 4 Dec 2026) even when offered, and the drawn sample toggles (wfs.ai_build, the kill switch).
    for (const k of ['rules.catalogue', 'wfs.gallery', 'rules.validation', 'wfs.ai_build', 'wfs.ai_do', 'wfs.kill_switch', 'rules.promotion_required']) expect(keys).not.toContain(k);
    expect(allSettings(timeSettingsPage(page18, data(), new Set())).map((d) => d.key)).toEqual(['workflow.ai_build', 'workflow.custom_buttons', 'custom.webforms.enabled']);
  });

  it('answer 3332: custom buttons are off by default, switched on here, with a link to the buttons page', () => {
    const page = timeSettingsPage(page18, data(), LINKS);
    expect(allSettings(page).find((d) => d.key === 'workflow.custom_buttons')).toMatchObject({ kind: 'toggle', value: false });
    expect(allSettings(page).map((d) => d.key)).toContain('wfs.custom_buttons');
    expect(allSettings(timeSettingsPage(page18, data({ 'workflow.custom_buttons': 'on' }), LINKS)).find((d) => d.key === 'workflow.custom_buttons')).toMatchObject({ value: true });
    expect(timeSettingsChanges({ 'workflow.custom_buttons': true }, data())).toEqual([{ key: 'workflow.custom_buttons', value: 'on' }]);
    // Negative: without the menu entry, no link.
    expect(allSettings(timeSettingsPage(page18, data(), new Set())).map((d) => d.key)).not.toContain('wfs.custom_buttons');
  });
  it('answer 3332 (2): web forms are off by default, switched on here, with a link to the web forms page', () => {
    const page = timeSettingsPage(page18, data(), LINKS);
    expect(allSettings(page).find((d) => d.key === 'custom.webforms.enabled')).toMatchObject({ kind: 'toggle', value: false });
    expect(allSettings(page).map((d) => d.key)).toContain('wfs.web_forms');
    expect(timeSettingsChanges({ 'custom.webforms.enabled': true }, data())).toEqual([{ key: 'custom.webforms.enabled', value: 'on' }]);
    // Negative: without the menu entry, no link.
    expect(allSettings(timeSettingsPage(page18, data(), new Set())).map((d) => d.key)).not.toContain('wfs.web_forms');
  });
});
