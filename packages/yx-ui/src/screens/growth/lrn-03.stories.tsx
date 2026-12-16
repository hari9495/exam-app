import type { Meta, StoryObj } from '@storybook/react-vite';
import { CourseBuilderScreen } from './learn-admin';
import { CoursesListScreen, type CourseRow } from './learn-live';
import { BUILDER_ITEMS, COURSES, PATHS } from './learn-data';
import { CourseReportPanel, type CourseReport } from './learn-course-report';

const meta: Meta = { title: 'Screens/Learning/LRN-03 · Course builder and learning paths', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

const ROWS: CourseRow[] = COURSES.slice(0, 6).map((c, i) => ({ ...c, status: i === 5 ? 'draft' : 'published', items: [6, 3, 4, 5, 2, 0][i], learners: [184, 211, 96, 18, 7, 0][i] }));
export const Courses: S = { name: 'L&D · courses list', render: () => <CoursesListScreen rows={ROWS} /> };
export const Content: S = { name: 'Content items', render: () => <CourseBuilderScreen course={COURSES[0]} items={BUILDER_ITEMS} paths={PATHS} /> };
export const Assessment: S = { name: 'Assessment picker', render: () => <CourseBuilderScreen course={COURSES[0]} items={BUILDER_ITEMS} paths={PATHS} tab="assessment" /> };
export const Certificate: S = { name: 'Certificate with Open Badge and Credly', render: () => <CourseBuilderScreen course={COURSES[0]} items={BUILDER_ITEMS} paths={PATHS} tab="certificate" /> };
export const Skills: S = { name: 'Skill mapping', render: () => <CourseBuilderScreen course={COURSES[5]} items={BUILDER_ITEMS} tab="skills" /> };
export const Settings: S = { name: 'Settings (cost, attendance, bond, live class)', render: () => <CourseBuilderScreen course={COURSES[5]} items={BUILDER_ITEMS} tab="settings" status="Published" /> };
export const Paths: S = { name: 'Learning paths', render: () => <CourseBuilderScreen course={COURSES[0]} items={BUILDER_ITEMS} paths={PATHS} tab="paths" /> };
export const NoRequiredItem: S = { name: 'Blocked: no required item', render: () => <CourseBuilderScreen course={COURSES[0]} items={BUILDER_ITEMS.map((i) => ({ ...i, required: false }))} /> };

// Answer 3310 (9): one course's report (the builder's Report tab).
const REPORT: CourseReport = {
  statuses: { Completed: 14, 'In progress': 6, Enrolled: 3, Overdue: 2 },
  averageProgress: 71,
  items: [
    { id: 'i1', title: 'Why food safety matters', required: true, done: 22 },
    { id: 'i2', title: 'Handwashing and hygiene', required: true, done: 18 },
    { id: 'i3', title: 'Allergen control', required: true, done: 15 },
    { id: 'i4', title: 'Further reading', required: false, done: 4 },
  ],
  funnel: { enrolled: 25, started: 22, completed: 14 },
  courseRating: { responses: 9, average: 4.2, comments: ['Short and practical.', 'More plant examples, please.'] },
  people: [
    { employeeId: 'p1', name: 'Gurpreet Kaur', department: 'Production', status: 'Overdue', progress: 33, dueOn: '2026-12-10', completedOn: null },
    { employeeId: 'p2', name: 'Manoj Patil', department: 'Production', status: 'Completed', progress: 100, dueOn: '2026-12-31', completedOn: '2026-12-04', managerRating: { score: 4, note: 'Runs the morning hygiene check now' } },
    { employeeId: 'p3', name: 'Sneha Ghosh', department: 'Quality', status: 'In progress', progress: 67, dueOn: '2026-12-31', completedOn: null },
  ],
};
export const Report: S = { name: 'Course report (status, items, funnel, people)', render: () => <div style={{ padding: 24 }}><CourseReportPanel report={REPORT} onExport={() => {}} /></div> };
export const ReportEmpty: S = { name: 'Course report · no one yet', render: () => <div style={{ padding: 24 }}><CourseReportPanel report={{ statuses: {}, averageProgress: 0, items: [], funnel: { enrolled: 0, started: 0, completed: 0 }, people: [] }} onExport={() => {}} /></div> };
