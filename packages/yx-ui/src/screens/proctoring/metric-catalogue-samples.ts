import type { CatalogueMetric, LiveMetricCatalogue, MetricCatalogueView } from './metric-catalogue-live';

// Report builder part 4: sample data for the live metric catalogue (stories and tests).
const STD: CatalogueMetric = {
  key: 'workforce.attrition_rate',
  name: 'Attrition rate',
  domain: 'Workforce',
  definition: 'Exits in the period as a share of the average month-end headcount.',
  formula: 'exits ÷ average month-end headcount × 100',
  unit: 'percent',
  version: 1,
  sensitivity: 'Internal',
  owner: 'YukthiX',
  calculated: false,
  status: 'published',
  usedIn: 3,
  history: [{ version: 1, note: 'First definition', by: 'YukthiX', approvedBy: null, at: null }],
};
export const CALC_PUBLISHED: CatalogueMetric = {
  id: '11111111-1111-4111-8111-111111111111',
  key: 'custom.leave_per_ten_people',
  name: 'Leave per ten people',
  domain: 'Calculated',
  definition: 'Leave days taken for every ten people.',
  formula: 'leave.days_taken × 10 ÷ workforce.headcount',
  unit: 'number',
  version: 2,
  sensitivity: 'Internal',
  owner: 'Asha Rao',
  ownerUserId: 'u-asha',
  calculated: true,
  status: 'published',
  rowVersion: 4,
  usedIn: 1,
  draft: null,
  pendingBy: null,
  history: [
    { version: 2, note: 'Per ten people instead of per person', by: 'Asha Rao', approvedBy: null, at: '2026-11-03T05:30:00Z' },
    { version: 1, note: 'First definition', by: 'Asha Rao', approvedBy: null, at: '2026-10-12T05:30:00Z' },
  ],
};
export const CALC_WAITING: CatalogueMetric = {
  ...CALC_PUBLISHED,
  id: '22222222-2222-4222-8222-222222222222',
  key: 'custom.exits_per_ten_people',
  name: 'Exits per ten people',
  formula: 'workforce.exits × 10 ÷ workforce.headcount',
  definition: '',
  version: 0,
  status: 'draft',
  rowVersion: 2,
  usedIn: 0,
  sensitivity: 'Confidential',
  draft: { formula: 'workforce.exits × 10 ÷ workforce.headcount', unit: 'number', description: 'Exits for every ten people.', sensitivity: 'Confidential' },
  pendingBy: { id: 'u-ravi', name: 'Ravi Kumar' },
  history: [],
};
export const CATALOGUE: MetricCatalogueView = {
  can: { manage: true },
  units: ['number', 'percent', 'days', 'people', 'count'],
  owners: [
    { id: 'u-asha', name: 'Asha Rao' },
    { id: 'u-ravi', name: 'Ravi Kumar' },
  ],
  inputs: [
    { key: 'leave.days_taken', name: 'Leave days taken', domain: 'Leave', sensitivity: 'Internal' },
    { key: 'workforce.headcount', name: 'Headcount', domain: 'Workforce', sensitivity: 'Internal' },
  ],
  metrics: [STD, CALC_PUBLISHED, CALC_WAITING],
};

const ok = () => Promise.resolve({});
export const catalogueLive = (over: Partial<LiveMetricCatalogue> = {}): LiveMetricCatalogue => ({
  state: 'ready',
  onRetry: () => undefined,
  catalogue: CATALOGUE,
  me: 'u-asha',
  onPreview: () => Promise.resolve({ month: '2026-11', total: { hidden: false, size: 240, value: 4.2 }, minGroup: 5, sensitivity: 'Internal', inherited: 'Internal' }),
  onCreate: ok,
  onUpdate: ok,
  onPublish: () => Promise.resolve({ status: 'published' }),
  onApprove: ok,
  onReject: ok,
  onRetire: ok,
  ...over,
});
