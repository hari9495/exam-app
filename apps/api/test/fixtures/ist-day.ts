// Calendar-date suites assume one India day from their first request to their last: a suite started in the last
// `minutes` before IST midnight waits it out (the API's "today" turned over mid-suite: cloud run 48372899347 at 23:51 IST).
export async function clearOfIstMidnight(minutes = 15): Promise<void> {
  const left = 86_400_000 - ((Date.now() + 330 * 60_000) % 86_400_000);
  if (left >= minutes * 60_000) return;
  // Waits on Date, not on a timer: the fake clock (E2E_FAKE_NOW) runs slower than real time under load.
  const until = Date.now() + left + 5_000;
  for (let i = 0; i < 2 * 60 * minutes && Date.now() < until; i++) await new Promise((r) => setTimeout(r, 1_000));
}

/** The IST calendar date now, YYYY-MM-DD. */
export const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
