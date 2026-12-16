import { createServer, type Server } from 'net';
import { AutomationService } from './automation.service';

jest.mock('bullmq', () => ({
  Queue: jest.fn().mockImplementation(() => ({ on: jest.fn(), add: jest.fn(), close: jest.fn() })),
  Worker: jest.fn().mockImplementation(() => ({ on: jest.fn(), close: jest.fn() })),
}));

// Answer 3332 loose end: a workflow's webhook step (and a rule's) is delivered by the engine through the pinned SSRF
// guard (publicHttpsFetch): https only, a public address only. A hook row pointing inward (made before the save-time
// check, or by hand) is refused at delivery and nothing reaches the address: the local listener sees no connection.
describe('webhook delivery refuses inward addresses (answer 3332)', () => {
  let server: Server;
  let port = 0;
  let connections = 0;
  beforeAll(async () => {
    server = createServer((s) => {
      connections++;
      s.destroy();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as { port: number }).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const deliverTo = async (url: string) => {
    const notes: string[] = [];
    const tx = {
      automationWebhook: { findFirst: jest.fn(async () => ({ id: 'h1', url, active: true, secretEncrypted: 'x' })) },
      workflowRunStep: { updateMany: jest.fn(async ({ data }: { data: { result: string } }) => void notes.push(data.result)) },
      automationRun: { findFirst: jest.fn(async () => null) },
    };
    const tenantPrisma = { forTenant: (_c: unknown, fn: (t: typeof tx) => unknown) => fn(tx) };
    const svc = new AutomationService(tenantPrisma as never, { decrypt: () => 'secret' } as never, {} as never);
    const job = { data: { org: 'o1', runId: '', webhookId: 'h1', index: 0, body: { recordId: 'r1' }, stepRowId: 's1' }, attemptsMade: 2, opts: { attempts: 3 } };
    await expect((svc as unknown as { deliver: (j: unknown) => Promise<unknown> }).deliver(job)).rejects.toThrow();
    return notes;
  };

  it.each([
    ['https://169.254.169.254/latest/meta-data'],
    ['https://127.0.0.1:PORT/hook'],
    ['https://localhost:PORT/hook'],
    ['http://localhost:PORT/hook'],
    ['https://[::1]:PORT/hook'],
  ])('%s is refused and nothing is sent', async (raw) => {
    const notes = await deliverTo(raw.replace('PORT', String(port)));
    expect(notes).toEqual([expect.stringMatching(/^Webhook failed: .* after 3 tries$/)]);
    expect(connections).toBe(0);
  });
});
