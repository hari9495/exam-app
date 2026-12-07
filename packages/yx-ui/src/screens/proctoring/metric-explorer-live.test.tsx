import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MetricExplorerScreen } from './analytics';
import { METRIC_SERIES, metricsLive } from './metric-explorer-samples';

// Report builder part 1: ANL-04 Metric explorer, live.
describe('Metric explorer (live, ANL-04)', () => {
  it('shows the metric with its definition, key, version and owner; hidden groups say why; choices go to the page', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onMetric = vi.fn();
    const onBy = vi.fn();
    render(<MetricExplorerScreen metrics={metricsLive({ onMetric, onBy })} />);
    expect(screen.getByRole('heading', { name: 'Metric explorer' })).toBeInTheDocument();
    expect(screen.getByText('Exits in the period as a share of the average month-end headcount.')).toBeInTheDocument();
    expect(screen.getByText('workforce.attrition_rate')).toBeInTheDocument();
    expect(screen.getByText(/· v1 ·/)).toBeInTheDocument();
    expect(screen.getByText(/Owner YukthiX/)).toBeInTheDocument();
    expect(screen.getByText(/Attrition rate 12.8 % · Whole company · 241.5 people on average/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Table' }));
    // Hidden groups say so (a secondary-suppressed group is not small, so not "fewer than 5"), with the rule under the table.
    // Three rows a page (the page fits 1278 x 635): Quality on page 1, People on page 2.
    expect(screen.getAllByText('Not shown')).toHaveLength(1);
    expect(screen.getByText(/Groups under 5 people show no figure; with one group hidden, the next smallest is hidden too/)).toBeInTheDocument();
    expect(screen.getByText('14.1 %')).toBeInTheDocument();
    await u.click(screen.getByRole('combobox', { name: /Split by/ }));
    await u.click(screen.getByRole('option', { name: 'Location' }));
    expect(onBy).toHaveBeenCalledWith('location');
    await u.click(screen.getByRole('combobox', { name: /Metric/ }));
    await u.click(screen.getByRole('option', { name: /Absent days/ }));
    expect(onMetric).toHaveBeenCalledWith('time.absent_days');
  });

  // Answer check 3103: a whole company under its minimum sees its own figures but no split (as Headcount and attrition).
  it('a whole company under the minimum sees its figures and no split', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    render(<MetricExplorerScreen metrics={metricsLive({ series: { state: 'ready', data: { ...METRIC_SERIES, total: { hidden: false, size: 4, value: 25 }, groups: [], scope: { people: 4, companyWide: true } } } })} />);
    expect(screen.getByText(/Whole company · 4 people on average/)).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByText('Your company has fewer than 5 people on average, so it is not split.')).toBeInTheDocument();
    expect(screen.queryByText('Not shown')).toBeNull();
  });

  it('negative: fewer than 5 people shows no figures; a refused split says why; no access; a load error', () => {
    const r = render(<MetricExplorerScreen metrics={metricsLive({ series: { state: 'ready', data: { ...METRIC_SERIES, total: { hidden: true }, groups: [], scope: { people: null, companyWide: false } } } })} />);
    expect(screen.getByText('Fewer than 5 people in this result')).toBeInTheDocument();
    expect(screen.queryByText('12.8')).toBeNull();
    r.unmount();
    const r2 = render(<MetricExplorerScreen metrics={metricsLive({ by: 'gender', series: { state: 'refused', data: null, message: "You can't split by Gender: it is hidden or masked for some people in your scope." } })} />);
    expect(screen.getByText('This split is not available to you')).toBeInTheDocument();
    expect(screen.getByText(/can't split by Gender/)).toBeInTheDocument();
    r2.unmount();
    const r3 = render(<MetricExplorerScreen metrics={metricsLive({ state: 'no-access', catalogue: null })} />);
    expect(screen.queryByRole('combobox', { name: /Metric/ })).toBeNull();
    r3.unmount();
    render(<MetricExplorerScreen metrics={metricsLive({ state: 'error', catalogue: null })} />);
    expect(screen.getByText("We couldn't load the metrics.")).toBeInTheDocument();
  });
});
