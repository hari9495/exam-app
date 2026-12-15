import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { AskAnalyticsService, askRequest, readPick } from './ask-analytics.service';

// Answer 3336 (ANL-09): the model only picks from this person's own catalogue; with no AI key Ask is off.
describe('Ask analytics', () => {
  const cat = { metrics: [{ key: 'workforce.headcount', name: 'Headcount', definition: 'People employed' }], dims: [{ key: 'department', label: 'Department' }] };
  const msg = (name: string, input: Record<string, unknown>) => ({ content: [{ type: 'tool_use', id: 't', name, input }] }) as unknown as BetaMessage;

  it('offers only the held metrics and splits, names the others as closed, and forces a tool', () => {
    const r = askRequest('claude-opus-5-5', 'How many people?', cat, '2026-12-15');
    const run = (r.tools as { name: string; input_schema: { properties: Record<string, { enum?: string[] }> } }[]).find((t) => t.name === 'run_metric')!;
    expect(run.input_schema.properties.metric!.enum).toEqual(['workforce.headcount']);
    expect(run.input_schema.properties.by!.enum).toEqual(['department']);
    expect(String(r.system)).toMatch(/may NOT open:[\s\S]*pay\.gross/);
    expect(r.tool_choice).toEqual({ type: 'any' });
    expect(r.messages).toEqual([{ role: 'user', content: 'How many people?' }]);
  });

  it('reads a valid pick; anything outside the catalogue or the limits is unclear', () => {
    expect(readPick(msg('run_metric', { metric: 'workforce.headcount', by: 'department', from: '2026-01', to: '2026-03', compare: 'none' }), cat)).toEqual({ kind: 'metric', metric: 'workforce.headcount', by: 'department', from: '2026-01', to: '2026-03', compare: 'none' });
    const bad = [
      { metric: 'pay.gross', by: 'department', from: '2026-01', to: '2026-03', compare: 'none' },
      { metric: 'workforce.headcount', by: 'gender', from: '2026-01', to: '2026-03', compare: 'none' },
      { metric: 'workforce.headcount', by: 'department', from: '2026-04', to: '2026-03', compare: 'none' },
      { metric: 'workforce.headcount', by: 'department', from: '2022-01', to: '2026-03', compare: 'none' },
      { metric: 'workforce.headcount', by: 'department', from: "2026-01'; DROP", to: '2026-03', compare: 'none' },
    ];
    for (const b of bad) expect(readPick(msg('run_metric', b), cat)).toEqual({ kind: 'cannot', reason: 'unclear' });
    expect(readPick(msg('cannot_answer', { reason: 'no_access', needs: 'pay.gross' }), cat)).toEqual({ kind: 'cannot', reason: 'no_access', needs: 'pay.gross' });
    expect(readPick({ content: [{ type: 'text', text: '42' }] } as unknown as BetaMessage, cat)).toEqual({ kind: 'cannot', reason: 'unclear' });
  });

  it('with no AI key: off, and a question is neither counted nor sent anywhere', async () => {
    const tenantPrisma = { forTenant: jest.fn() };
    const metrics = { viewerFor: jest.fn(async () => ({})), catalogue: jest.fn(), series: jest.fn() };
    const s = new AskAnalyticsService(tenantPrisma as never, metrics as never, null);
    const user = { userId: 'u', role: 'org_admin', organizationId: 'o' };
    expect(await s.state(user)).toEqual({ on: false });
    expect(await s.ask({ organizationId: 'o', isSuperAdmin: false }, user, 'Headcount?')).toEqual({ on: false });
    expect(tenantPrisma.forTenant).not.toHaveBeenCalled();
    expect(metrics.catalogue).not.toHaveBeenCalled();
  });
});
