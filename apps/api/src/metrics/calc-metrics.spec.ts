import { CALC_LIMITS, calcKeyOf, calcMetric, evaluate, inheritedSensitivity, parseFormula, sourceOfInputs } from './calc-metrics';
import { metricOf, monthEnds, splitCells, type EventRow, type HeadRow } from './metric-rules';

// Report builder part 4: the arithmetic parser (no names outside the metric list, no functions, division by zero),
// sensitivity inheritance, the one-source rule, and a calculated metric's value on the same rows as its inputs.
const days = monthEnds('2025-04', '2025-06');
const heads = (dept: string, n: number): HeadRow[] => days.flatMap((day) => Array.from({ length: n }, (_, i) => ({ emp: `${dept}${i}`, day, dims: { department: dept } })));
const leave = (dept: string, n: number): EventRow[] => Array.from({ length: n }, (_, i) => ({ emp: `${dept}${i}`, day: '2025-05-02', weight: 1, kind: 'leave', dims: { department: dept } }));

describe('calculated metrics: the formula parser', () => {
  it('reads metric keys, numbers, + − × ÷ (and the ASCII signs) and brackets, with the usual order', () => {
    const { ast, inputs } = parseFormula('(leave.days_taken + 2) × 10 ÷ workforce.headcount − 1');
    expect(inputs.sort()).toEqual(['leave.days_taken', 'workforce.headcount']);
    expect(evaluate(ast, { 'leave.days_taken': 8, 'workforce.headcount': 20 })).toBe(4);
    expect(evaluate(parseFormula('workforce.exits + 2 + 3 * 4 - -1 / 2').ast, { 'workforce.exits': 0 })).toBe(14.5);
    expect(evaluate(parseFormula('workforce.exits / 3').ast, { 'workforce.exits': 1 })).toBe(0.33);
  });

  it('negative: refuses names outside the standard list, functions, SQL, broken shapes and every limit', () => {
    const bad = (f: string, msg: RegExp) => expect(() => parseFormula(f)).toThrow(msg);
    bad('', /Enter a formula/);
    bad('salary.total / 2', /not a standard metric/);
    bad('custom.my_metric + 1', /not a standard metric/);
    bad('max(workforce.exits, 1)', /something we don't know|not a standard metric/);
    bad("workforce.exits; DROP TABLE users", /something we don't know/);
    bad('workforce.exits +', /ends too soon/);
    bad('(workforce.exits + 1', /not closed/);
    bad('workforce.exits + 1)', /never opened/);
    bad('workforce.exits 2', /Put a sign/);
    bad('workforce.exits * / 2', /Two signs/);
    bad('2 + 3', /at least one metric/);
    bad('x'.repeat(CALC_LIMITS.chars + 1), /too long/);
    bad(`${'('.repeat(CALC_LIMITS.depth + 1)}workforce.exits${')'.repeat(CALC_LIMITS.depth + 1)}`, /nests too deep/);
    bad(Array.from({ length: 31 }, () => '1').join('+') + '+workforce.exits', /too long/);
    bad('workforce.headcount + workforce.exits + workforce.attrition_rate + workforce.voluntary_attrition_rate + leave.days_taken + leave.days_per_head', /at most 5 metrics/);
  });

  it('division by zero, a missing input or a non-number gives no value (never Infinity)', () => {
    const { ast } = parseFormula('leave.days_taken / workforce.headcount');
    expect(evaluate(ast, { 'leave.days_taken': 4, 'workforce.headcount': 0 })).toBeNull();
    expect(evaluate(ast, { 'leave.days_taken': null, 'workforce.headcount': 4 })).toBeNull();
    expect(evaluate(parseFormula('workforce.exits / (2 - 2)').ast, { 'workforce.exits': 3 })).toBeNull();
  });

  it('negative: inputs from two areas are refused (they count different people); Headcount joins any area', () => {
    expect(sourceOfInputs(['leave.days_taken', 'workforce.headcount'])).toBe('leave');
    expect(sourceOfInputs(['workforce.headcount'])).toBe('workforce');
    expect(() => sourceOfInputs(['leave.days_taken', 'time.absent_days'])).toThrow(/one area/);
    expect(() => sourceOfInputs(['workforce.exits', 'time.late_days'])).toThrow(/one area/);
  });

  it('sensitivity is inherited from the most restrictive input', () => {
    expect(inheritedSensitivity(['leave.days_taken', 'workforce.headcount'])).toBe('Internal');
    const conf = metricOf('workforce.exits')! as { sensitivity: string };
    const was = conf.sensitivity;
    conf.sensitivity = 'Confidential';
    try {
      expect(inheritedSensitivity(['workforce.exits', 'workforce.headcount'])).toBe('Confidential');
    } finally {
      conf.sensitivity = was;
    }
  });

  it('the key comes from the name and never takes a standard key', () => {
    expect(calcKeyOf('Leave days per 10 people!')).toBe('custom.leave_days_per_people');
    expect(() => calcKeyOf('1')).toThrow(/two letters/);
  });

  it('a calculated metric is computed on the same rows and suppressed like any metric', () => {
    const m = calcMetric({ key: 'custom.leave_per_10', name: 'Leave per 10 people', description: '', formula: 'leave.days_taken × 10 ÷ workforce.headcount', unit: 'number', version: 1, sensitivity: 'Internal', owner: 'A' });
    expect(m.source).toBe('leave');
    expect(m.keys.sort()).toEqual(['leave.view', 'people.analytics.view']);
    const H = [...heads('big', 20), ...heads('tiny', 3)];
    const E = [...leave('big', 10), ...leave('tiny', 3)];
    const cells = splitCells(m, 'department', days, H, E, 5);
    // big: 10 days ÷ 20 people × 10 = 5; tiny (3 people) and, by secondary suppression, nothing else left to hide.
    expect(cells.find((c) => c.id === 'big')).toMatchObject({ hidden: true });
    expect(cells.find((c) => c.id === 'tiny')).toMatchObject({ hidden: true });
    const three = splitCells(m, 'department', days, [...H, ...heads('mid', 8)], [...E, ...leave('mid', 4)], 5);
    expect(three.find((c) => c.id === 'big')).toMatchObject({ hidden: false, value: 5 });
    expect(three.find((c) => c.id === 'tiny')).toMatchObject({ hidden: true });
  });
  it('a version built on older standard inputs is flagged newer definition, never recomputed silently', () => {
    const base = { key: 'custom.exit_rate', name: 'Exit rate', description: '', formula: 'workforce.exits ÷ workforce.headcount', unit: 'percent' as const, version: 1, sensitivity: 'Internal' as const, owner: 'A' };
    const at = (k: string) => metricOf(k)!.version;
    expect(calcMetric({ ...base, inputs: { 'workforce.exits': at('workforce.exits'), 'workforce.headcount': at('workforce.headcount') } }).newerInputs).toBe(false);
    expect(calcMetric({ ...base, inputs: { 'workforce.exits': at('workforce.exits') - 1, 'workforce.headcount': at('workforce.headcount') } }).newerInputs).toBe(true);
    // A version saved before input versions were kept has nothing to compare: not flagged.
    expect(calcMetric(base).newerInputs).toBe(false);
  });
});
