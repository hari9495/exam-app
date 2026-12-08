import { apiFetch } from './api-client';
import { waitForRun } from './yx-report-builder';

jest.mock('./api-client', () => ({ apiFetch: jest.fn(), apiFetchBlob: jest.fn() }));

// Report builder part 6: a queued run is asked for until it is ready or refused.
describe('waitForRun', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.mocked(apiFetch).mockReset();
  });

  const flush = async (n: number) => {
    for (let i = 0; i < n; i++) await jest.advanceTimersByTimeAsync(3000);
  };

  it('asks again while running and returns the result when ready', async () => {
    const result = { kind: 'grouped' };
    jest.mocked(apiFetch).mockResolvedValueOnce({ state: 'running' }).mockResolvedValueOnce({ state: 'ready', result });
    const queued: boolean[] = [];
    let tok = 'tok';
    const p = waitForRun('run-1', () => tok, (q) => queued.push(q));
    await flush(1);
    tok = 'tok-2';
    await flush(1);
    await expect(p).resolves.toBe(result);
    // Each ask sends the token current at that moment (a refresh while waiting is used).
    expect(jest.mocked(apiFetch).mock.calls.map((c) => c[2])).toEqual(['tok', 'tok-2']);
    expect(queued).toEqual([true, false]);
  });

  it('a refused run rejects with its reason as a 400 (shown as refused)', async () => {
    jest.mocked(apiFetch).mockResolvedValueOnce({ state: 'refused', message: 'This report is too large: narrow the period or the filters.' });
    const queued: boolean[] = [];
    const p = waitForRun('run-2', () => 'tok', (q) => queued.push(q));
    const caught = p.catch((e) => e);
    await flush(1);
    expect(await caught).toMatchObject({ status: 400, message: 'This report is too large: narrow the period or the filters.' });
    expect(queued).toEqual([true, false]);
  });

  it('stops asking when the query is cancelled', async () => {
    const ctl = new AbortController();
    const queued: boolean[] = [];
    const caught = waitForRun('run-3', () => 'tok', (q) => queued.push(q), ctl.signal).catch((e) => e);
    ctl.abort();
    await flush(2);
    expect(await caught).toBeDefined();
    expect(apiFetch).not.toHaveBeenCalled();
    expect(queued).toEqual([true, false]);
  });
});
