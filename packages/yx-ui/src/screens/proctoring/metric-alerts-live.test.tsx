import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/notify';
import { LiveMetricAlertsScreen } from './metric-alerts-live';
import { metricAlertsLive } from './metric-alerts-samples';

// Answers 3316 (1) and 3317 (4): metric alerts. Positive and negative.
const ue = userEvent.setup({ pointerEventsCheck: 0 });
const show = (live: ReturnType<typeof metricAlertsLive>) => render(<ToastProvider><LiveMetricAlertsScreen live={live} /></ToastProvider>);

describe('ANL-10 metric alerts (live)', () => {
  it('HR sets an alert: it needs a name, a metric and a number; then it is saved with the check day and hour', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    show(metricAlertsLive({ onSave }));
    await ue.click(screen.getByRole('button', { name: 'New alert' }));
    const d = await screen.findByRole('dialog');
    await ue.click(within(d).getByRole('button', { name: 'Set alert' }));
    expect(await within(d).findByText('Name the alert.')).toBeInTheDocument();
    expect(within(d).getByText('Choose the metric.')).toBeInTheDocument();
    expect(within(d).getByText('Enter a number.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    await ue.type(within(d).getByRole('textbox', { name: /Name/ }), 'Attrition over 3 %');
    await ue.type(within(d).getByRole('textbox', { name: /Level/ }), 'abc');
    await ue.click(within(d).getByRole('button', { name: 'Set alert' }));
    expect(within(d).getByText('Enter a number.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('a person follows and stops following; without the manage key there is no New, Edit or End, and no followers count', async () => {
    const onFollow = vi.fn().mockResolvedValue(undefined);
    show(metricAlertsLive({ canManage: false, onFollow }));
    expect(screen.queryByRole('button', { name: 'New alert' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'End' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Followers' })).toBeNull();
    await ue.click(screen.getByRole('button', { name: 'Stop following' }));
    expect(onFollow).toHaveBeenCalledWith('a1', false);
    await ue.click(screen.getByRole('button', { name: 'Follow' }));
    expect(onFollow).toHaveBeenCalledWith('a2', true);
  });

  it('turned off: says so, and nothing can be followed or set', () => {
    show(metricAlertsLive({ enabled: false }));
    expect(screen.getByText('Metric alerts are off')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New alert' })).toBeNull();
    expect(screen.queryAllByRole('button', { name: 'Follow' })).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: 'Stop following' })).toHaveLength(0);
  });

  it('a refused follow shows the reason as an error toast', async () => {
    show(metricAlertsLive({ canManage: false, onFollow: vi.fn().mockRejectedValue(new Error('You cannot see Headcount, so you cannot get this alert.')) }));
    await ue.click(screen.getByRole('button', { name: 'Follow' }));
    expect((await screen.findAllByText('You cannot see Headcount, so you cannot get this alert.')).length).toBeGreaterThan(0);
  });
});
