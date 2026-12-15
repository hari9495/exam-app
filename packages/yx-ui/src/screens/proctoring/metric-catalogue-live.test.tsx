import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MetricCatalogueScreen } from './analytics';
import { CALC_PUBLISHED, CALC_WAITING, CATALOGUE, catalogueLive } from './metric-catalogue-samples';

// Report builder part 4: ANL-07 Metric catalogue, live, with calculated metrics.
const u = () => userEvent.setup({ pointerEventsCheck: 0 });
const row = (name: string) => screen.getByRole('row', { name: new RegExp(name) });

describe('Metric catalogue (live, ANL-07)', () => {
  it('lists standard and calculated metrics; a standard one shows its definition and no changes', async () => {
    render(<MetricCatalogueScreen live={catalogueLive()} />);
    expect(screen.getByRole('heading', { name: 'Metric catalogue' })).toBeInTheDocument();
    expect(screen.getAllByText('Calculated').length).toBeGreaterThan(0);
    expect(screen.getByText('Exits in the period as a share of the average month-end headcount.')).toBeInTheDocument();
    expect(screen.getByText(/Standard metrics change only with a release note/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('a calculated metric shows its owner, use, changelog (dates as 3 Nov 2026), and publishes with a toast-ready result', async () => {
    const onPublish = vi.fn().mockResolvedValue({ status: 'published' });
    const user = u();
    render(<MetricCatalogueScreen live={catalogueLive({ catalogue: { ...CATALOGUE, metrics: [{ ...CALC_PUBLISHED, draft: { formula: 'leave.days_taken × 100 ÷ workforce.headcount', unit: 'number', description: '', sensitivity: 'Internal' } }] }, onPublish })} />);
    expect(screen.getByText('Asha Rao', { selector: 'dd, dd *' })).toBeInTheDocument();
    expect(screen.getByText('1 saved report')).toBeInTheDocument();
    expect(screen.getByText(/v2: Per ten people instead of per person/)).toBeInTheDocument();
    expect(screen.getByText('A change is not published yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Per hundred');
    await user.click(within(dialog).getByRole('button', { name: 'Publish' }));
    expect(onPublish).toHaveBeenCalledWith(CALC_PUBLISHED.id, 4, 'Per hundred');
  });

  it('maker-checker: the maker waits; a second person approves or turns down with a reason (never a disabled button)', async () => {
    const onApprove = vi.fn().mockResolvedValue({});
    const onReject = vi.fn().mockResolvedValue({});
    const user = u();
    const view = { ...CATALOGUE, metrics: [CALC_WAITING] };
    const { unmount } = render(<MetricCatalogueScreen live={catalogueLive({ catalogue: view, me: 'u-ravi' })} />);
    expect(screen.getByText('Waits for a second person', { selector: '[class*="badge"], [class*="badge"] *' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve and publish' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
    unmount();
    render(<MetricCatalogueScreen live={catalogueLive({ catalogue: view, me: 'u-asha', onApprove, onReject })} />);
    expect(screen.getByText('Ravi Kumar asks you to approve this Confidential change')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Turn down' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Turn down' }));
    expect(onReject).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Say why, so the maker can fix it.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'Use average headcount');
    await user.click(within(dialog).getByRole('button', { name: 'Turn down' }));
    expect(onReject).toHaveBeenCalledWith(CALC_WAITING.id, 2, 'Use average headcount');
    await user.click(screen.getByRole('button', { name: 'Approve and publish' }));
    expect(onApprove).toHaveBeenCalledWith(CALC_WAITING.id, 2);
  });

  it("the draft's author never sees Approve, even when someone else sent the change", () => {
    // Asha wrote the draft, Ravi sent it for approval: Asha is not the second person.
    const view = { ...CATALOGUE, metrics: [{ ...CALC_WAITING, draftBy: 'u-asha' }] };
    const { unmount } = render(<MetricCatalogueScreen live={catalogueLive({ catalogue: view, me: 'u-asha' })} />);
    expect(screen.queryByRole('button', { name: 'Approve and publish' })).not.toBeInTheDocument();
    expect(screen.getByText('Waits for a second person', { selector: '[class*="alert"] *, [role="status"] *, [role="alert"] *, h2, h3, h4, strong, p, div' })).toBeInTheDocument();
    unmount();
    // A third manager approves.
    render(<MetricCatalogueScreen live={catalogueLive({ catalogue: view, me: 'u-meena' })} />);
    expect(screen.getByRole('button', { name: 'Approve and publish' })).toBeInTheDocument();
  });

  it('the checker sees the change beside what is published: formula, unit, sensitivity and meaning', () => {
    // A published Confidential metric whose waiting change makes it Internal, in percent, with a new meaning.
    const lowering = { ...CALC_PUBLISHED, sensitivity: 'Confidential' as const, pendingBy: { id: 'u-ravi', name: 'Ravi Kumar' }, draft: { formula: 'leave.days_taken × 100 ÷ workforce.headcount', unit: 'percent' as const, description: 'Leave days per hundred people.', sensitivity: 'Internal' as const } };
    render(<MetricCatalogueScreen live={catalogueLive({ catalogue: { ...CATALOGUE, metrics: [lowering] }, me: 'u-asha' })} />);
    const change = screen.getByText('A change is not published yet').closest('[role="status"], [role="alert"], .yx-inline-alert, div')!.parentElement!;
    expect(within(change).getByText('leave.days_taken × 100 ÷ workforce.headcount')).toBeInTheDocument();
    expect(within(change).getByText(/A number → Percent/)).toBeInTheDocument();
    expect(within(change).getByText(/Leave days taken for every ten people\. → Leave days per hundred people\./)).toBeInTheDocument();
    const sens = within(change).getByText('Sensitivity').closest('div')!;
    expect(within(sens).getByText('Confidential')).toBeInTheDocument();
    expect(within(sens).getByText('Internal')).toBeInTheDocument();
  });

  it('the builder: missing parts are named on Save; the preview shows last month; a refused formula says why', async () => {
    const onCreate = vi.fn().mockResolvedValue({});
    const onPreview = vi.fn().mockRejectedValueOnce(new Error('salary.total is not a standard metric.')).mockResolvedValueOnce({ month: '2026-11', total: { hidden: false, size: 240, value: 4.2 }, minGroup: 5, sensitivity: 'Internal', inherited: 'Internal' });
    const user = u();
    render(<MetricCatalogueScreen live={catalogueLive({ onCreate, onPreview })} />);
    await user.click(screen.getByRole('button', { name: 'New calculated metric' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a name of at least 2 letters.')).toBeInTheDocument();
    expect(screen.getAllByText('Enter a formula.').length).toBeGreaterThan(0);
    await user.type(screen.getByRole('textbox', { name: /Name/ }), 'Leave per head');
    await user.type(screen.getByRole('textbox', { name: /Formula/ }), 'salary.total / 2');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('salary.total is not a standard metric.')).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: /Formula/ }));
    await user.type(screen.getByRole('textbox', { name: /Formula/ }), 'leave.days_taken ÷ workforce.headcount');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText('Preview, Nov 2026')).toBeInTheDocument();
    expect(screen.getByText('4.2')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Confidential' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(onCreate).toHaveBeenCalledWith({ name: 'Leave per head', formula: 'leave.days_taken ÷ workforce.headcount', unit: 'number', description: '', sensitivity: 'Confidential', ownerUserId: 'u-asha' });
  });

  it('negative: without the manage key there is no builder and no actions; the API reason shows when an action is refused', async () => {
    const user = u();
    const { unmount } = render(<MetricCatalogueScreen live={catalogueLive({ catalogue: { ...CATALOGUE, can: { manage: false }, metrics: [CATALOGUE.metrics[0]!, CALC_PUBLISHED] } })} />);
    expect(screen.queryByRole('button', { name: 'New calculated metric' })).not.toBeInTheDocument();
    await user.click(row('Leave per ten people'));
    expect(screen.queryByRole('button', { name: 'Retire' })).not.toBeInTheDocument();
    unmount();
    const onRetire = vi.fn().mockRejectedValue(new Error('Someone changed this metric. Reload and try again.'));
    render(<MetricCatalogueScreen live={catalogueLive({ catalogue: { ...CATALOGUE, metrics: [CALC_PUBLISHED] }, onRetire })} />);
    await user.click(screen.getByRole('button', { name: 'Retire' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Retire' }));
    expect(await screen.findByText('Someone changed this metric. Reload and try again.')).toBeInTheDocument();
  });
});
