// 3011: the two moved clocks for tonight's run, from today's India date:
//   month_start  the 1st of next month at 00:15 India time (still the last day of this month in UTC)
//   sunday       the next Sunday at 10:00 India time
// Prints `name=value` lines for $GITHUB_OUTPUT. `node when.cjs 2026-12-02` checks a given day.
const today = process.argv[2] ?? new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const [y, m, d] = today.split('-').map(Number);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const monthStart = iso(Date.UTC(y, m, 1));
const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
const sunday = iso(Date.UTC(y, m - 1, d + (dow === 0 ? 7 : 7 - dow)));
process.stdout.write(`month_start=${monthStart}T00:15:00+05:30\nsunday=${sunday}T10:00:00+05:30\n`);
