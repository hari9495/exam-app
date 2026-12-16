import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnalyticsHomeScreen, AskAnalyticsScreen, DashboardBuilderScreen } from './analytics';
import { askLive, builderLive, dashWidget, homeLive } from './dashboards-samples';
import { METRIC_SERIES } from './metric-explorer-samples';

// Answer 3336: ANL-01, ANL-03 and ANL-09 live. Positive and negative: real cards and figures only, locked widgets show no
// figure, charts the metric layer cannot feed are "Coming soon", Ask is off without the AI provider.
describe('Analytics home (live, ANL-01)', () => {
  it('lists my and shared dashboards, templates and library questions; every card opens; search narrows', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onOpen = vi.fn();
    const onTemplate = vi.fn();
    const onQuestion = vi.fn();
    render(<AnalyticsHomeScreen live={homeLive({ onOpen, onTemplate, onQuestion })} />);
    await u.click(screen.getByRole('link', { name: 'Leadership monthly' }));
    expect(onOpen).toHaveBeenCalledWith('d2');
    expect(screen.getByText('From Lakshmi Venkatesan · you see your own scope')).toBeInTheDocument();
    expect(screen.getByText('Home dashboard')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Clone' }));
    expect(onTemplate).toHaveBeenCalledWith('hr', 'clone');
    await u.click(screen.getByRole('link', { name: 'Who is leaving?' }));
    expect(onQuestion).toHaveBeenCalledWith('Who is leaving?');
    await u.type(screen.getByRole('textbox', { name: 'Search analytics' }), 'hosur');
    expect(screen.queryByRole('link', { name: 'Leadership monthly' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hosur plant weekly' })).toBeInTheDocument();
  });

  it('negative: first use shows the empty states, no template without held metrics, no access', () => {
    const { unmount } = render(<AnalyticsHomeScreen live={homeLive({ mine: [], shared: [], templates: [], questions: [] })} />);
    expect(screen.getByText('You have no dashboards yet.')).toBeInTheDocument();
    expect(screen.getByText('Nothing shared with you yet.')).toBeInTheDocument();
    expect(screen.getByText('No template uses only metrics you can open.')).toBeInTheDocument();
    unmount();
    render(<AnalyticsHomeScreen live={homeLive({ state: 'no-access' })} />);
    expect(screen.queryByText('My dashboards')).not.toBeInTheDocument();
  });
});

describe('Dashboard builder (live, ANL-03)', () => {
  it('draws each widget from its own figures; the wizard goes metric, dimension, period, chart and adds', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onAdd = vi.fn();
    const onDraft = vi.fn();
    render(<DashboardBuilderScreen live={builderLive({ wizardOpen: true, onAdd, onDraft, preview: { state: 'ready', data: METRIC_SERIES } })} />);
    expect(screen.getByRole('link', { name: 'Open in the explorer' })).toHaveAttribute('href', '/yx/analytics/explorer?metric=workforce.attrition_rate');
    // The edit bar speaks of this dashboard, not a person's home: no "Reset to company layout".
    expect(screen.getByRole('group', { name: /^Editing / })).toHaveTextContent('Editing this dashboard.');
    expect(screen.queryByRole('button', { name: 'Reset to company layout' })).not.toBeInTheDocument();
    await u.click(screen.getByRole('radio', { name: /Absent days/ }));
    await u.click(screen.getByRole('button', { name: 'Next' }));
    await u.click(screen.getByRole('radio', { name: /Location/ }));
    await u.click(screen.getByRole('button', { name: 'Next' }));
    await u.click(screen.getByRole('radio', { name: /Last 12 months vs same period last year/ }));
    await u.click(screen.getByRole('button', { name: 'Next' }));
    expect(onDraft).toHaveBeenLastCalledWith({ metric: 'time.absent_days', by: 'location', period: 'last_12', compare: true, chart: 'bar' });
    // Charts the metric layer cannot feed are not offered.
    for (const c of [/Stacked bar/, /Funnel/, /Gauge/]) expect(screen.getByRole('button', { name: c })).toBeDisabled();
    await u.click(screen.getByRole('button', { name: 'Trend' }));
    await u.click(screen.getByRole('button', { name: 'Add to dashboard' }));
    expect(onAdd).toHaveBeenCalledWith({ metric: 'time.absent_days', by: 'location', period: 'last_12', compare: true, chart: 'trend' });
  });

  it('negative: a locked widget shows no figure; a hidden result says why; a viewer cannot edit or share', () => {
    render(
      <DashboardBuilderScreen
        live={builderLive({
          editable: false,
          share: null,
          widgets: [dashWidget({ locked: true, metric: 'pay.gross', series: { state: 'loading', data: null } }), dashWidget({ id: 'w2', series: { state: 'ready', data: { ...METRIC_SERIES, total: { hidden: true } } } })],
        })}
      />,
    );
    expect(screen.getByText("You don't have access to salary data")).toBeInTheDocument();
    expect(screen.getByText('Fewer than 5 people in this result')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add widget/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /^Editing / })).not.toBeInTheDocument();
    expect(screen.queryByText('12.8')).not.toBeInTheDocument();
  });

  it('a new dashboard asks for a name; sharing sends roles, people and the home role; a refusal is shown', async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onSave = vi.fn();
    const shareSave = vi.fn(async () => {});
    const { unmount } = render(<DashboardBuilderScreen live={builderLive({ unsaved: true, share: null, onSave })} />);
    await u.click(screen.getByRole('button', { name: 'Save dashboard' }));
    const dlg = screen.getByRole('dialog', { name: 'Save dashboard' });
    await u.clear(within(dlg).getByRole('textbox'));
    expect(within(dlg).getByRole('button', { name: 'Save dashboard' })).toBeDisabled();
    await u.type(within(dlg).getByRole('textbox'), 'Plant');
    await u.click(within(dlg).getByRole('button', { name: 'Save dashboard' }));
    expect(onSave).toHaveBeenCalledWith('Plant');
    unmount();
    render(<DashboardBuilderScreen live={builderLive({ share: { ...builderLive().share!, current: [{ value: 'r:pm', label: 'Plant managers' }], error: 'Karthik cannot see every metric on this dashboard.', onSave: shareSave } })} />);
    await u.click(screen.getByRole('button', { name: 'Share' }));
    const share = screen.getByRole('dialog', { name: /Share Hosur plant weekly/ });
    expect(within(share).getByText('Karthik cannot see every metric on this dashboard.')).toBeInTheDocument();
    await u.click(within(share).getByRole('switch', { name: 'Set as home dashboard for Plant managers' }));
    await u.click(within(share).getByRole('button', { name: 'Share' }));
    expect(shareSave).toHaveBeenCalledWith({ userIds: [], roleIds: ['pm'], homeRoleIds: ['pm'] });
  });
});

describe('Ask analytics (live, ANL-09)', () => {
  it('answers with the metric used, filters and scope written from the figures', () => {
    render(<AskAnalyticsScreen live={askLive()} />);
    expect(screen.getByText(/Attrition rate for the whole company was 12.8 % from Jan 2026 to Mar 2026 \(241.5 people on average\)/)).toBeInTheDocument();
    expect(screen.getByText('workforce.attrition_rate v1')).toBeInTheDocument();
    expect(screen.getByText('Your access: the whole company')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Metric definition/ })).toHaveAttribute('href', '/yx/analytics/explorer?metric=workforce.attrition_rate');
  });

  it('negative: a refusal in words, a hidden result with no figure, and no AI provider', () => {
    const { unmount } = render(
      <AskAnalyticsScreen
        live={askLive({
          turns: [
            { id: 'a', question: 'Who earns the most?', answer: { kind: 'refused', message: "Gross pay is not in your access: you don't have access to salary data." } },
            { id: 'b', question: 'Attrition?', answer: { kind: 'answer', byLabel: 'Department', series: { ...METRIC_SERIES, total: { hidden: true } } } },
          ],
        })}
      />,
    );
    expect(screen.getByText(/you don't have access to salary data/)).toBeInTheDocument();
    expect(screen.getByText(/covers fewer than 5 people, so no figure is shown/)).toBeInTheDocument();
    unmount();
    render(<AskAnalyticsScreen live={askLive({ state: 'off', turns: [] })} />);
    expect(screen.getByText('Ask needs the AI provider')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
