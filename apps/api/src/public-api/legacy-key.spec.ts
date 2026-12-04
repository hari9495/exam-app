import { LEGACY_OFF_DEFAULT, LEGACY_OFF_KEY, isoDay, legacyIsOff, legacyOffMessage } from './legacy-key';
import { PLATFORM_SETTING_DEFS } from '../platform/platform-settings';

describe('answer 3048: the older company key switch-off day', () => {
  it('the default is 90 days after this release (3 Dec 2026)', () => {
    expect(LEGACY_OFF_DEFAULT).toBe('2027-03-03');
    expect((Date.parse(`${LEGACY_OFF_DEFAULT}T00:00:00Z`) - Date.parse('2026-12-03T00:00:00Z')) / 86_400_000).toBe(90);
  });

  it('off on the day itself and after it, on before', () => {
    expect(legacyIsOff('2027-03-03', '2027-03-02')).toBe(false);
    expect(legacyIsOff('2027-03-03', '2027-03-03')).toBe(true);
    expect(legacyIsOff('2027-03-03', '2027-04-01')).toBe(true);
  });

  it('only a real calendar day is a day', () => {
    expect(isoDay(' 2027-03-03 ')).toBe('2027-03-03');
    for (const bad of ['2027-02-30', '3 March 2027', '2027-3-3', '']) expect(isoDay(bad)).toBeNull();
  });

  it('the refusal names the day and the way to named keys', () => {
    expect(legacyOffMessage('2027-03-03')).toMatch(/switched off on 3 March 2027\. Create a named key in Settings › Integrations & Developers › Developers › API keys/);
  });

  it('the platform setting takes a real day only', () => {
    const def = PLATFORM_SETTING_DEFS[LEGACY_OFF_KEY]!;
    expect(def.default).toBe(LEGACY_OFF_DEFAULT);
    expect(def.check('2027-06-01')).toEqual({ value: '2027-06-01' });
    expect(def.check('2027-02-30')).toHaveProperty('error');
  });
});

