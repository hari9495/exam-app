import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { TimesheetApprovalCard } from '../../components/notify';
import { checkTimesheet, newTimesheetLine, wordCount } from '../../components/timesheet';
import { TimesheetScreen, type LiveTimesheet } from './ops';
import { MY_TIMESHEET, TODAY } from './live/fixtures';
import type { MyTimesheet } from './live/types';

// Founder change, answer 1787: a comment per day. Under each day with hours a "Comment" link opens a small box with a
// live word count; Submit is refused until every day with hours has enough words (the company's rule); Save draft never
// asks; days with no hours have no link; pre-filled days start with no comment.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const ok = () => vi.fn(async () => ({}));
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
const RULE = { required: true, minWords: 20 };
const sheet = (data: MyTimesheet): LiveTimesheet => ({ state: 'ready', data, week: data.week, today: TODAY, onWeek: vi.fn(), onSave: ok(), onSubmit: ok(), onWithdraw: ok() });
const show = (live: LiveTimesheet) => render(<ToastProvider><TimesheetScreen live={live} /></ToastProvider>);
// MY_TIMESHEET: two rows, hours on Monday, Tuesday and Wednesday only.
const all = (n: number) => [words(n), words(n), words(n), '', '', '', ''];
const links = () => screen.getAllByRole('button', { name: /^Comment/ });

describe('a comment per day (1787)', () => {
  it('a Comment link only under days with hours; it opens a box with a live count', async () => {
    show(sheet({ ...MY_TIMESHEET, noteRule: RULE }));
    expect(links()).toHaveLength(6);
    await ue.click(links()[0]!);
    const box = screen.getByRole('textbox', { name: /^Comment for .*, Mon / });
    expect(screen.getByText('0 of 20 words')).toBeInTheDocument();
    await ue.type(box, 'Fixed the build');
    expect(screen.getByText('3 of 20 words')).toBeInTheDocument();
  });

  it('the week grid opens the comment in a small box under that day, headed with the day and project, never inside the table', async () => {
    show(sheet({ ...MY_TIMESHEET, noteRule: RULE }));
    await ue.click(links()[0]!);
    const box = screen.getByRole('textbox', { name: /^Comment for .*, Mon / });
    const pop = box.closest('.yx-ts__comment-pop')!;
    expect(pop).not.toBeNull();
    expect(box.closest('table')).toBeNull();
    expect(within(pop as HTMLElement).getByText(/^Mon .* · /)).toBeInTheDocument();
    // Negative: Escape closes it; opening another day shows only that day's box.
    await ue.keyboard('{Escape}');
    expect(screen.queryByRole('textbox', { name: /^Comment for / })).toBeNull();
    await ue.click(links()[1]!);
    expect(screen.getAllByRole('textbox', { name: /^Comment for / })).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: /^Comment for .*, Tue / })).toBeInTheDocument();
  });

  it('clicking into a day box with hours opens its comment under it; the box itself never moves', async () => {
    show(sheet({ ...MY_TIMESHEET, noteRule: RULE }));
    const hours = screen.getAllByRole('textbox', { name: /Tue .* hours$/ })[0]!;
    const before = hours.closest('td')!.querySelector('.yx-ts__cell')!.children.length;
    await ue.click(hours);
    expect(screen.getByRole('textbox', { name: /^Comment for .*, Tue / })).toBeInTheDocument();
    expect(hours).toHaveFocus();
    // The comment's state is a corner dot, positioned over the box: the cell gains no rows.
    expect(hours.closest('td')!.querySelector('.yx-ts__cell')!.children.length).toBe(before);
    // Negative: a day with no hours opens nothing.
    await ue.click(screen.getAllByRole('textbox', { name: /Thu .* hours$/ })[0]!);
    expect(screen.queryByRole('textbox', { name: /^Comment for .*, Thu / })).toBeNull();
  });

  it('saved comments are listed under the grid; with none it says so', async () => {
    show(sheet({ ...MY_TIMESHEET, noteRule: RULE }));
    const card = screen.getByRole('region', { name: 'Comments this week' });
    expect(within(card).getByText(/No comments yet/)).toBeInTheDocument();
    await ue.click(links()[0]!);
    await ue.type(screen.getByRole('textbox', { name: /^Comment for .*, Mon / }), 'Fixed the build');
    expect(within(card).getByText('Fixed the build')).toBeInTheDocument();
    expect(within(card).queryByText(/No comments yet/)).toBeNull();
  });

  it('Submit is refused when one day with hours has no comment, or is 1 word short; nothing is saved or sent', async () => {
    const missing = sheet({ ...MY_TIMESHEET, noteRule: RULE, lines: MY_TIMESHEET.lines.map((l, i) => ({ ...l, comments: i ? [words(20), words(20), '', '', '', '', ''] : all(20) })) });
    const a = show(missing);
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    expect(screen.getByText(/Row 2, Wed: write a comment of at least 20 words \(0 so far\)/)).toBeInTheDocument();
    expect(missing.onSave).not.toHaveBeenCalled();
    a.unmount();
    const short = sheet({ ...MY_TIMESHEET, noteRule: RULE, lines: MY_TIMESHEET.lines.map((l, i) => ({ ...l, comments: i ? [words(20), words(19), words(20), '', '', '', ''] : all(20) })) });
    show(short);
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    expect(screen.getByText(/Row 2, Tue: write a comment of at least 20 words \(19 so far\)/)).toBeInTheDocument();
    expect(short.onSubmit).not.toHaveBeenCalled();
  });

  it('every day with hours at 20 words: saved with the comments and sent', async () => {
    const live = sheet({ ...MY_TIMESHEET, noteRule: RULE, lines: MY_TIMESHEET.lines.map((l) => ({ ...l, comments: all(20) })) });
    show(live);
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    await waitFor(() => expect(live.onSubmit).toHaveBeenCalled());
    const saved = (live.onSave as ReturnType<typeof vi.fn>).mock.calls[0]![1] as { comments: string[] }[];
    expect(saved[0]!.comments.map(wordCount)).toEqual([20, 20, 20, 0, 0, 0, 0]);
  });

  it('Save draft works with no comment at all; the setting off sends empty comments', async () => {
    const draft = sheet({ ...MY_TIMESHEET, noteRule: RULE });
    const a = show(draft);
    await ue.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(draft.onSave).toHaveBeenCalledTimes(1));
    a.unmount();
    const off = sheet({ ...MY_TIMESHEET, noteRule: { required: false, minWords: 20 } });
    show(off);
    await ue.click(links()[0]!);
    expect(screen.getByText('0 words · optional')).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    await waitFor(() => expect(off.onSubmit).toHaveBeenCalled());
  });

  it('rules: days with no hours need none; a pre-filled row starts with no comment; no rule asks nothing', () => {
    expect(wordCount('  Fixed  two\nbugs. ')).toBe(3);
    const filled = { ...newTimesheetLine(), projectId: 'p1', hours: [8, null, 4, null, null, null, null] };
    expect(filled.comments).toBeUndefined(); // 1735: the person writes their own words
    expect(checkTimesheet([filled], 24, RULE).map((p) => p.message)).toEqual(['Row 1, Mon: write a comment of at least 20 words (0 so far)', 'Row 1, Wed: write a comment of at least 20 words (0 so far)']);
    expect(checkTimesheet([{ ...filled, comments: [words(20), '', words(20), '', '', '', ''] }], 24, RULE)).toEqual([]);
    expect(checkTimesheet([filled], 24)).toEqual([]);
  });

  it('the row approver reads each day’s comment on the approval card', () => {
    render(<TimesheetApprovalCard employee={{ name: 'Priya Nair' }} weekLabel="Week of 2 Nov" lines={[{ id: 'l1', project: 'NRP', hours: 16, comments: ['Built the checkout page.', '', 'Client call'] }]} onApprove={vi.fn()} onSendBack={vi.fn()} />);
    const card = screen.getByText('Mon: Built the checkout page.').closest('li')!;
    expect(within(card).getByText('Wed: Client call')).toBeInTheDocument();
  });
});

// Founder walk (13 Nov 2026): at 1278 x 635 the grid fits, Total in view. jsdom has no layout, so these hold the parts
// that make it fit: day headers without the year (the week's range above has it) and one-line day labels with a tooltip.
describe('the timesheet grid fits a laptop screen', () => {
  it('day headers show the day and month, not the year; the week range keeps the year', () => {
    show(sheet(MY_TIMESHEET));
    const heads = screen.getAllByRole('columnheader').map((h) => h.textContent ?? '');
    const days = heads.filter((t) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/.test(t));
    expect(days).toHaveLength(7);
    expect(days.some((t) => /\d{4}/.test(t))).toBe(false);
    expect(screen.getAllByText(/\d{4} – \d{1,2} \w{3} \d{4}/).length).toBeGreaterThan(0);
  });

  it('negative: a long holiday name keeps its full text in the tooltip, never cut away', () => {
    show(sheet(MY_TIMESHEET));
    for (const el of document.querySelectorAll('.yx-ts__dayexp')) expect(el.getAttribute('title')).toBe(el.textContent);
  });
});

// Answer 1886: "Submit opens …" is shown once: beside Submit until pressed, then only in the error box.
describe('the submit-opens line is shown once', () => {
  it('beside Submit before pressing; only in the error box after', async () => {
    render(<ToastProvider><TimesheetScreen /></ToastProvider>);
    expect(screen.getAllByText(/Opens Thu 1 Oct, your last workday/)).toHaveLength(1);
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    expect(screen.getByText(/Submit opens Thu 1 Oct/)).toBeInTheDocument();
    expect(screen.queryByText(/^Opens Thu 1 Oct/)).toBeNull();
  });

  it('negative: the hint never disappears before Submit is pressed', () => {
    render(<ToastProvider><TimesheetScreen /></ToastProvider>);
    expect(screen.queryByText(/Fix these before sending/)).toBeNull();
    expect(screen.getByText(/^Opens Thu 1 Oct/)).toBeInTheDocument();
  });
});

// Answer 3300 (6): hours on a holiday or a full day of leave: warn (default), block or allow, as the company chose.
describe('hours on a holiday or a day of leave (3300 (6))', () => {
  const offWeek = (rule: 'warn' | 'block' | 'allow'): MyTimesheet => ({ ...MY_TIMESHEET, offDayHours: rule, days: MY_TIMESHEET.days.map((x, k) => (k === 0 ? { ...x, holiday: 'Pongal' } : x)) });
  it('warn: the week shows the days and still goes', async () => {
    const live = sheet(offWeek('warn'));
    show(live);
    expect(screen.getByText('Hours on a holiday or a day of leave')).toBeInTheDocument();
    expect(screen.getByText(/\(Pongal\): you can send the week/)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    await waitFor(() => expect(live.onSubmit).toHaveBeenCalled());
  });
  it('block: the week is not sent and says which days to move', async () => {
    const live = sheet(offWeek('block'));
    show(live);
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    expect(await screen.findByText(/does not take hours on a holiday or a day of leave: move the hours on .*\(Pongal\)/)).toBeInTheDocument();
    expect(live.onSubmit).not.toHaveBeenCalled();
  });
  it('allow, or no hours on the holiday: nothing is said', () => {
    show(sheet(offWeek('allow')));
    expect(screen.queryByText('Hours on a holiday or a day of leave')).toBeNull();
  });
});

// Answer 3300 (5): a week under the minimum or over the maximum hours: off (default), warn or block.
describe('weekly minimum and maximum hours (3300 (5))', () => {
  const total = MY_TIMESHEET.lines.reduce((s, l) => s + l.minutes.reduce((a, b) => a + b, 0), 0) / 60;
  const limits = (check: 'off' | 'warn' | 'block', min: number | null, max: number | null): MyTimesheet => ({ ...MY_TIMESHEET, weekHours: { check, min, max } });
  it('warn: under the minimum is shown and the week still goes', async () => {
    const live = sheet(limits('warn', total + 10, null));
    show(live);
    expect(screen.getByText(`The week has ${total} h, under the ${total + 10} h minimum`)).toBeInTheDocument();
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    await waitFor(() => expect(live.onSubmit).toHaveBeenCalled());
  });
  it('block: over the maximum is refused before sending', async () => {
    const live = sheet(limits('block', null, total - 1));
    show(live);
    await ue.click(screen.getByRole('button', { name: 'Submit week' }));
    expect(await screen.findByText(new RegExp(`over the ${total - 1} h maximum: change the hours before sending`))).toBeInTheDocument();
    expect(live.onSubmit).not.toHaveBeenCalled();
  });
  it('off, or inside the limits: nothing is said', () => {
    show(sheet(limits('warn', 1, 100)));
    expect(screen.queryByText(/The week has/)).toBeNull();
  });
});
