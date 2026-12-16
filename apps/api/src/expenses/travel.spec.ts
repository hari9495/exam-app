import { DevFakeTravelPartner, NoTravelPartner, lateNotice, perDiemSegments, openBalance, settleClaim, travelPartnerFromEnv, tripBudget } from './travel';

describe('answer 3303 (3): per diem places from the trip legs', () => {
  const leg = (fromCity: string, toCity: string, departOn: string, country = 'IN') => ({ fromCity, toCity, country, departOn });
  it('one place per stop; the journey home adds to the last stop', () => {
    expect(perDiemSegments('2026-11-02', '2026-11-07', [leg('Mumbai', 'Pune', '2026-11-02'), leg('Pune', 'Delhi', '2026-11-04'), leg('Delhi', 'Mumbai', '2026-11-07')])).toEqual([
      { city: 'Pune', country: 'IN', from: '2026-11-02', days: 2 },
      { city: 'Delhi', country: 'IN', from: '2026-11-04', days: 4 },
    ]);
  });
  it('a one-way trip runs the last stop to the end; two legs on one day skip the place passed through', () => {
    expect(perDiemSegments('2026-11-02', '2026-11-03', [leg('Mumbai', 'Dubai', '2026-11-02', 'AE')])).toEqual([{ city: 'Dubai', country: 'AE', from: '2026-11-02', days: 2 }]);
    expect(perDiemSegments('2026-11-02', '2026-11-04', [leg('Mumbai', 'Delhi', '2026-11-02'), leg('Delhi', 'Agra', '2026-11-02')])).toEqual([{ city: 'Agra', country: 'IN', from: '2026-11-02', days: 3 }]);
    expect(perDiemSegments('2026-11-02', '2026-11-04', [])).toEqual([]);
  });
});

describe('answer 3303 (6): trip notice', () => {
  it('flags fewer days than asked; enough days or off is fine', () => {
    expect(lateNotice('2026-12-20', '2026-12-15', false, '7')).toEqual({ kind: 'domestic', needed: 7, given: 5 });
    expect(lateNotice('2026-12-20', '2026-12-15', true, '14')).toEqual({ kind: 'international', needed: 14, given: 5 });
    expect(lateNotice('2026-12-22', '2026-12-15', false, '7')).toBeNull();
    expect(lateNotice('2026-12-16', '2026-12-15', false, 'off')).toBeNull();
  });
});

describe('expenses E4: travel partner seam (XP-4.03)', () => {
  const leg = { fromCity: 'Bengaluru', toCity: 'Mumbai', departOn: '2026-11-02', mode: 'air', stayNights: 0 };

  it('the dev fake books a leg with a stable reference and a company-paid fare', async () => {
    const a = new DevFakeTravelPartner();
    const b = await a.book(leg);
    expect(b).toEqual({ provider: 'dev-fake', ref: 'FAKE-20261102-BENMUM', kind: 'ticket', title: 'Bengaluru → Mumbai (air)', amount: '5400.00' });
    expect(await a.book(leg)).toEqual(b);
  });

  it('without a partner, booking is refused with a plain reason', async () => {
    await expect(new NoTravelPartner().book()).rejects.toThrow('Upload the ticket instead');
  });

  it('picks the adapter from the environment, never the fake in production', () => {
    expect(travelPartnerFromEnv(undefined).name).toBe('none');
    expect(travelPartnerFromEnv('dev-fake').name).toBe('dev-fake');
    const was = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      expect(() => travelPartnerFromEnv('dev-fake')).toThrow('not allowed in production');
    } finally {
      process.env.NODE_ENV = was;
    }
  });
});

describe('expenses E4: advance arithmetic (XP-4.04)', () => {
  it('open balance is the amount less every settlement', () => {
    expect(openBalance('10000', ['7000']).toFixed(2)).toBe('3000.00');
    expect(openBalance(null, []).toFixed(2)).toBe('0.00');
  });

  it('₹10,000 advance, ₹7,000 claimed: nothing more paid, ₹3,000 to return', () => {
    expect(settleClaim('10000', '7000')).toEqual({ adjusted: '7000.00', netPayable: '0.00', leftOnAdvance: '3000.00' });
  });

  it('a claim above the advance pays the difference', () => {
    expect(settleClaim('10000', '12500.50')).toEqual({ adjusted: '10000.00', netPayable: '2500.50', leftOnAdvance: '0.00' });
    expect(settleClaim('0', '800')).toEqual({ adjusted: '0.00', netPayable: '800.00', leftOnAdvance: '0.00' });
  });

  it('company-paid bookings count against the trip budget', () => {
    expect(tripBudget('20000', ['5400'], ['7000'])).toEqual({ estimate: '20000.00', companyPaid: '5400.00', claimed: '7000.00', used: '12400.00', left: '7600.00' });
  });
});
