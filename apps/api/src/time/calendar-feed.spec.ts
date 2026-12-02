import { feedIcs, leaveTitle } from './calendar-feed.service';

// Tier 3 item 90: the feed's text, positive and negative.
describe('calendar feed text', () => {
  it('leave says only that the person is away (no type, reason or medical detail)', () => {
    expect(leaveTitle({ fromOn: '2026-12-10', toOn: '2026-12-12', fromHalf: 'full', toHalf: 'full' })).toBe('On leave');
    expect(leaveTitle({ fromOn: '2026-12-10', toOn: '2026-12-10', fromHalf: 'second', toHalf: 'second' })).toBe('On leave (second half)');
    expect(leaveTitle({ fromOn: '2026-12-10', toOn: '2026-12-11', fromHalf: 'second', toHalf: 'full' })).toBe('On leave');
  });

  it('all-day items end the day after (exclusive), timed items keep their instants and place', () => {
    const ics = feedIcs([
      { id: 'leave-1', summary: 'On leave', allDay: { from: '2026-12-10', to: '2026-12-12' } },
      { id: 'session-1', summary: 'Training: Food safety', timed: { start: new Date('2026-12-15T04:30:00Z'), end: new Date('2026-12-15T06:30:00Z'), location: 'Hosur plant, room 2' } },
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261210');
    expect(ics).toContain('DTEND;VALUE=DATE:20261213');
    expect(ics).toContain('SUMMARY:On leave');
    expect(ics).toContain('DTSTART:20261215T043000Z');
    expect(ics).toContain('LOCATION:Hosur plant\\, room 2');
    expect(ics).toContain('UID:leave-1@yukthix');
  });

  it('no items is still a valid, empty calendar', () => {
    const ics = feedIcs([]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).not.toContain('BEGIN:VEVENT');
  });
});
