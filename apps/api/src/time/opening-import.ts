// Answer 3234: opening leave balances from a CSV or Excel file. This part reads and checks the table only (no database):
// the header, then each row's own fields. The service resolves the people and leave types and adds every row or none.

export const OPENING_COLUMNS = ['employee_code', 'leave_type', 'days', 'as_of', 'reason'] as const;
const REQUIRED = ['employee_code', 'leave_type', 'days'] as const;
export const OPENING_MAX_ROWS = 5000;

export interface OpeningRow {
  line: number;
  employeeCode: string;
  typeCode: string;
  days: number;
  asOf: string;
  reason: string;
  problems: string[];
}

const validDay = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** The rows of the file, each with its own problems. Throws (with a plain message) when the file as a whole is wrong. */
export function parseOpeningTable(table: string[][], today: string): OpeningRow[] {
  const nonEmpty = table.map((cells, i) => ({ cells, line: i + 1 })).filter((r) => r.cells.some((c) => c?.trim()));
  if (nonEmpty.length < 2) throw new Error('The file has no rows under the header.');
  const header = nonEmpty[0].cells.map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const unknown = header.filter((h) => h && !(OPENING_COLUMNS as readonly string[]).includes(h));
  if (unknown.length) throw new Error(`Unknown column: ${unknown.join(', ')}. Use: ${OPENING_COLUMNS.join(', ')}.`);
  const missing = REQUIRED.filter((r) => !header.includes(r));
  if (missing.length) throw new Error(`Missing column: ${missing.join(', ')}.`);
  if (nonEmpty.length - 1 > OPENING_MAX_ROWS) throw new Error(`At most ${OPENING_MAX_ROWS} rows per file.`);
  const seen = new Map<string, number>();
  return nonEmpty.slice(1).map(({ cells, line }) => {
    const cell = (k: string) => (header.indexOf(k) < 0 ? '' : (cells[header.indexOf(k)] ?? '').trim());
    const problems: string[] = [];
    const employeeCode = cell('employee_code');
    const typeCode = cell('leave_type');
    if (!employeeCode) problems.push('Give the employee code.');
    if (!typeCode) problems.push('Give the leave type code.');
    const rawDays = cell('days');
    const days = Number(rawDays);
    if (!/^\d+(\.\d{1,2})?$/.test(rawDays) || days <= 0 || days > 400) problems.push('Days must be more than 0 and at most 400, with up to 2 decimals.');
    const asOf = cell('as_of') || today;
    if (!validDay(asOf)) problems.push('As of must be a date written YYYY-MM-DD.');
    else if (asOf > today) problems.push('As of cannot be in the future.');
    const reason = cell('reason') || 'Opening balance (import)';
    if (reason.length > 200) problems.push('Keep the reason to 200 characters.');
    const key = `${employeeCode.toLowerCase()}|${typeCode.toLowerCase()}|${asOf}`;
    if (employeeCode && typeCode && seen.has(key)) problems.push(`The same person, leave type and date is on row ${seen.get(key)}.`);
    else seen.set(key, line);
    return { line, employeeCode, typeCode, days: problems.length ? 0 : days, asOf, reason, problems };
  });
}
