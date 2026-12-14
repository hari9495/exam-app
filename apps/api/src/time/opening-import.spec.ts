import { parseOpeningTable } from './opening-import';

// Answer 3234: reading the opening-balance file. Positive and negative.
const today = '2026-12-14';
describe('opening balances file', () => {
  it('reads the rows; as_of defaults to today and the reason to the import', () => {
    const rows = parseOpeningTable([['Employee code', 'leave_type', 'days', 'as_of'], ['KF-3', 'EL', '12.5', '2026-12-01'], [], ['KF-4', 'CL', '3', '']], today);
    expect(rows).toEqual([
      { line: 2, employeeCode: 'KF-3', typeCode: 'EL', days: 12.5, asOf: '2026-12-01', reason: 'Opening balance (import)', problems: [] },
      { line: 4, employeeCode: 'KF-4', typeCode: 'CL', days: 3, asOf: today, reason: 'Opening balance (import)', problems: [] },
    ]);
  });
  it('negative: each bad field is named on its row; a repeated person, type and date points to the first row', () => {
    const rows = parseOpeningTable([['employee_code', 'leave_type', 'days', 'as_of'], ['', 'EL', '0', '2026-13-01'], ['KF-3', 'EL', '1.234', '2027-01-01'], ['KF-5', 'EL', '2', ''], ['kf-5', 'el', '4', '']], today);
    expect(rows[0].problems).toEqual(['Give the employee code.', 'Days must be more than 0 and at most 400, with up to 2 decimals.', 'As of must be a date written YYYY-MM-DD.']);
    expect(rows[1].problems).toEqual(['Days must be more than 0 and at most 400, with up to 2 decimals.', 'As of cannot be in the future.']);
    expect(rows[2].problems).toEqual([]);
    expect(rows[3].problems).toEqual(['The same person, leave type and date is on row 4.']);
    expect(parseOpeningTable([['employee_code', 'leave_type', 'days'], ['KF-3', 'EL', '-2']], today)[0].problems).toHaveLength(1);
  });
  it('negative: a wrong header or an empty file is refused as a whole', () => {
    expect(() => parseOpeningTable([['employee_code', 'leave_type', 'days']], today)).toThrow('no rows');
    expect(() => parseOpeningTable([['employee_code', 'days', 'salary'], ['KF-3', '1', '9']], today)).toThrow('Unknown column: salary');
    expect(() => parseOpeningTable([['employee_code', 'days'], ['KF-3', '1']], today)).toThrow('Missing column: leave_type');
  });
});
