import { checkConsents, ipHash, isSlug, jobSlug, officerContact, safeColor, withOfficer } from './careers-rules';

// The keyed hashes derive their key from the API secret (security review F10).
process.env.JWT_ACCESS_SECRET ??= 'unit-test-secret-only-for-these-hashes';

describe('careers rules (AT3)', () => {
  it('job slugs are ASCII, readable and carry a stable id part', () => {
    expect(jobSlug('Senior Accountant', 'Chennai', '7f3k2a99-0000-0000-0000-000000000000')).toBe('senior-accountant-chennai-7f3k2a');
    expect(jobSlug('Ingénieur — Qualité / R&D', null, 'abcdef12-0000')).toBe('ingenieur-qualite-r-d-abcdef');
    expect(jobSlug('உதவியாளர்', 'சென்னை', 'abcdef12-0000')).toBe('job-abcdef');
    expect(isSlug(jobSlug('A'.repeat(300), 'B', 'abcdef12'))).toBe(false); // longer than an entity slug, but still slug-shaped
    expect(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(jobSlug('A'.repeat(300), 'B', 'abcdef12'))).toBe(true);
  });

  it('only #rrggbb colours reach the page', () => {
    expect(safeColor('#1A2b3C')).toBe('#1A2b3C');
    expect(safeColor('red;background:url(x)')).toBeNull();
    expect(safeColor('#fff')).toBeNull();
  });

  it('the IP is kept only as a salted hash', () => {
    expect(ipHash('1.2.3.4')).toMatch(/^[0-9a-f]{64}$/);
    expect(ipHash('1.2.3.4')).not.toBe(ipHash('1.2.3.5'));
    expect(ipHash(null)).toBeNull();
  });

  it('the application notice is required at its current version; a stale page is refused', () => {
    const notices = [{ id: 'a', purpose: 'application', version: 3 }, { id: 't', purpose: 'talent_pool', version: 1 }];
    expect(checkConsents(notices, []).problem).toMatch(/accept/);
    expect(checkConsents(notices, [{ purpose: 'application', version: 2 }])).toMatchObject({ stale: true });
    expect(checkConsents(notices, [{ purpose: 'application', version: 3 }]).record.map((r) => r.purpose)).toEqual(['application']);
    expect(checkConsents(notices, [{ purpose: 'application', version: 3 }, { purpose: 'talent_pool', version: 1 }]).record).toHaveLength(2);
    expect(checkConsents([], []).problem).toBeNull();
  });

  it('YX-SEC-29: every notice prints the privacy officer contact; with none named the text is left as it is', async () => {
    expect(withOfficer('We use your details.', 'dpo@kaveri.test')).toBe('We use your details.\n\nPrivacy officer: dpo@kaveri.test');
    expect(withOfficer('We use your details.', '')).toBe('We use your details.');
    const tx = (value: string | null) => ({ setting: { findFirst: jest.fn().mockResolvedValue(value === null ? null : { value }) } });
    expect(await officerContact(tx('  dpo@kaveri.test ') as never, 'o1')).toBe('dpo@kaveri.test');
    expect(await officerContact(tx('   ') as never, 'o1')).toBe('');
    expect(await officerContact(tx(null) as never, 'o1')).toBe('');
  });
});
