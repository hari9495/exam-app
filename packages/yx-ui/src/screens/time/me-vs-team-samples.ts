// Tier 3 items 88 and 89: sample data for the stories and tests.
import type { MyInsights } from './live/types';

const TYPES = [
  { id: 'cl', name: 'Casual leave' },
  { id: 'el', name: 'Earned leave' },
  { id: 'sl', name: 'Sick leave' },
];
export const SAMPLE_INSIGHTS: MyInsights = {
  year: 2026,
  compare: { hoursPerDay: { me: 8.4, team: 8.1, teamSize: 6 }, leaveDays: { me: 9, team: 11.5, teamSize: 6 } },
  usage: {
    me: { types: TYPES, months: [[1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0], [0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]] },
    team: { size: 8, types: TYPES, months: [[3, 2, 4, 2, 1, 2, 3, 2, 2, 4, 1, 0], [2, 0, 5, 1, 9, 6, 1, 0, 3, 8, 2, 0], [2, 3, 1, 0, 1, 2, 4, 3, 1, 1, 2, 0]] },
  },
};
