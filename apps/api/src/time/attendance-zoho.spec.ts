import { namedCodes } from './time-core';

// Attendance and roster (Zoho comparison answers): the pure rules of the build.
describe('answer 3301 (2): named people by employee code', () => {
  it('reads a comma or line list, ignores case and spaces', () => {
    expect(namedCodes(' kf-0177, KF-0182\nkf-0190 ')).toEqual(new Set(['KF-0177', 'KF-0182', 'KF-0190']));
  });
  it('an empty list names nobody (negative)', () => {
    expect(namedCodes('').size).toBe(0);
    expect(namedCodes(' , \n ').size).toBe(0);
  });
});
