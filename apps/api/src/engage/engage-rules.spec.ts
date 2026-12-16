import { blockedWord, carriesAmount, pinnedNow, reminderDue } from './engage-rules';

describe('engage rules', () => {
  it('spots an amount meant to stay in the app', () => {
    expect(carriesAmount('September bonus: ₹12,000 credited')).toBe(true);
    expect(carriesAmount('Bonus of Rs. 5000')).toBe(true);
    expect(carriesAmount('INR 300 meal card')).toBe(true);
    expect(carriesAmount('Revised canteen hygiene rules, Hosur plant')).toBe(false);
    expect(carriesAmount('Hall 2 on floor 3')).toBe(false);
  });
  it('finds a blocked word as a whole word only, in any case', () => {
    expect(blockedWord('You are an IDIOT, frankly', ['idiot'])).toBe('idiot');
    expect(blockedWord('Idiotic plan', ['idiot'])).toBeNull();
    expect(blockedWord('Great work team', ['idiot', ''])).toBeNull();
    expect(blockedWord('a (b) c', ['(b)'])).toBe('(b)');
  });
  it('reminds on day 2 and day 5 after publishing, then stops (answer 2602)', () => {
    expect(reminderDue('2026-11-01', '2026-11-02', 0)).toBe(false);
    expect(reminderDue('2026-11-01', '2026-11-03', 0)).toBe(true);
    expect(reminderDue('2026-11-01', '2026-11-05', 1)).toBe(false);
    expect(reminderDue('2026-11-01', '2026-11-06', 1)).toBe(true);
    expect(reminderDue('2026-11-01', '2026-12-01', 2)).toBe(false);
  });
});

describe('answer 3324 (4) pinned until a date', () => {
  const on = (pinned: boolean, until: string | null) => ({ pinned, pinnedUntil: until ? new Date(`${until}T00:00:00Z`) : null });
  it('stays pinned through its last day, and drops off the day after', () => {
    expect(pinnedNow(on(true, '2026-12-20'), '2026-12-20')).toBe(true);
    expect(pinnedNow(on(true, '2026-12-20'), '2026-12-21')).toBe(false);
  });
  it('no date: pinned until removed; not pinned is never pinned', () => {
    expect(pinnedNow(on(true, null), '2030-01-01')).toBe(true);
    expect(pinnedNow(on(false, null), '2026-12-20')).toBe(false);
  });
});
