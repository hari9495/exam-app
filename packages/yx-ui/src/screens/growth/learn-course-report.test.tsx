import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CourseReportPanel, type CourseReport } from './learn-course-report';

// Answer 3310 (9): one course's report. Positive and negative.
const REPORT: CourseReport = {
  statuses: { Completed: 1, Overdue: 1 },
  averageProgress: 50,
  items: [{ id: 'a', title: 'Read', required: true, done: 2 }, { id: 'b', title: 'Extra', required: false, done: 0 }],
  funnel: { enrolled: 2, started: 2, completed: 1 },
  people: [{ employeeId: 'e1', name: 'Arjun', department: 'Quality', status: 'Overdue', progress: 0, dueOn: '2026-12-01', completedOn: null }],
};

describe('LRN-03 course report', () => {
  it('shows the funnel, average progress, each item and each person; exports', async () => {
    const onExport = vi.fn();
    render(<CourseReportPanel report={REPORT} onExport={onExport} />);
    expect(screen.getByText('Completed: 1')).toBeInTheDocument();
    expect(screen.getByText('Overdue: 1')).toBeInTheDocument();
    expect(screen.getByText('Extra (optional)')).toBeInTheDocument();
    expect(screen.getByText('2 of 2')).toBeInTheDocument();
    expect(screen.getByText('Arjun')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Export for audit' }));
    expect(onExport).toHaveBeenCalled();
  });

  it("answers 3310 (15), 3324 (3): the learners' average and comments, and each manager rating; none shows no rating card", () => {
    const { unmount } = render(<CourseReportPanel report={{ ...REPORT, courseRating: { responses: 2, average: 4.5, comments: ['Useful'] }, people: [{ ...REPORT.people[0], managerRating: { score: 3, note: 'Getting there' } }] }} onExport={() => {}} />);
    expect(screen.getByText('Course rating · 2 ratings')).toBeInTheDocument();
    expect(screen.getByText('Useful')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 · Getting there')).toBeInTheDocument();
    unmount();
    render(<CourseReportPanel report={{ ...REPORT, courseRating: { responses: 0, average: null, comments: [] } }} onExport={() => {}} />);
    expect(screen.queryByText(/Course rating/)).toBeNull();
  });

  it('negative: nobody on the course says so instead of empty numbers', () => {
    render(<CourseReportPanel report={{ statuses: {}, averageProgress: 0, items: [], funnel: { enrolled: 0, started: 0, completed: 0 }, people: [] }} onExport={() => {}} />);
    expect(screen.getByText('No one has this course yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Export for audit' })).toBeNull();
  });
});
