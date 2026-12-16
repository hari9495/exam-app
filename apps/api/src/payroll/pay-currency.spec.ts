import { netInCurrency } from './pay-currency';

describe('net pay in another currency (answer 3300 (7))', () => {
  it('divides the rupee net by the rupees for one unit, 2 places half up', () => {
    expect(netInCurrency('83200.00', '83.2').toFixed(2)).toBe('1000.00');
    expect(netInCurrency('100000.00', '83.2').toFixed(2)).toBe('1201.92');
    expect(netInCurrency('0.00', '83.2').toFixed(2)).toBe('0.00');
  });
  it('a negative net (recovered next month) stays negative', () => {
    expect(netInCurrency('-832.00', '83.2').toFixed(2)).toBe('-10.00');
  });
});
