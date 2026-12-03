// Stub BullMQ so constructing the service doesn't open a real Redis connection (which otherwise
// keeps the event loop alive and hangs the run). deliver/handle are exercised directly.
jest.mock('bullmq', () => ({ Worker: jest.fn().mockImplementation(() => ({ on: jest.fn(), close: jest.fn() })) }));

import { WebhookDeliveryWorkerService } from './webhook-delivery.worker.service';
import { TenantPrismaService, OrgSecretsCryptoService } from '@exam-platform/shared';
import { createHmac } from 'crypto';
import { promises as dns } from 'node:dns';

// Security review F13: the worker posts through the pinned fetch; here it hands over to the test's fetch mock.
jest.mock('../common/ssrf', () => ({ ...jest.requireActual('../common/ssrf'), pinnedFetch: (...a: unknown[]) => (global as any).fetch(...a) }));

describe('WebhookDeliveryWorkerService', () => {
  let worker: WebhookDeliveryWorkerService;
  let tenantPrisma: { forTenant: jest.Mock };
  let cryptoService: { decrypt: jest.Mock };
  const originalFetch = global.fetch;

  beforeEach(() => {
    tenantPrisma = { forTenant: jest.fn() };
    cryptoService = { decrypt: jest.fn().mockReturnValue('plaintext-secret') };
    worker = new WebhookDeliveryWorkerService({} as any, tenantPrisma as any, cryptoService as any);
    // SSRF guard resolves the target host; mock DNS so tests never hit the network.
    jest.spyOn(dns, 'lookup').mockResolvedValue([{ address: '93.184.216.34', family: 4 }] as any);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('signs the payload with HMAC-SHA256 of the decrypted secret and posts it', async () => {
    const delivery = {
      id: 'delivery-1', payloadJson: JSON.stringify({ id: 'inv-1' }),
      organization: { webhookUrl: 'https://example.com/hook', webhookSecretEncrypted: 'encrypted-blob' },
    };
    const tx = { webhookDelivery: { findUniqueOrThrow: jest.fn().mockResolvedValue(delivery), update: jest.fn() } };
    tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });

    await (worker as any).handle({ data: { deliveryId: 'delivery-1' } });

    const expectedSignature = createHmac('sha256', 'plaintext-secret').update(delivery.payloadJson).digest('hex');
    const sent = (global.fetch as jest.Mock).mock.calls[0];
    expect(sent[0]).toBe('https://example.com/hook');
    expect(sent[1]).toMatchObject({ method: 'POST', body: delivery.payloadJson, headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': expectedSignature, 'X-YukthiX-Delivery': 'delivery-1' } });
    // PLT-15 replay protection: the timed signature covers "<time>.<body>" with the same secret.
    const ts = sent[1].headers['X-YukthiX-Timestamp'] as string;
    expect(Math.abs(Number(ts) - Date.now() / 1000)).toBeLessThan(60);
    expect(sent[1].headers['X-YukthiX-Signature']).toBe(`t=${ts},v1=${createHmac('sha256', 'plaintext-secret').update(`${ts}.${delivery.payloadJson}`).digest('hex')}`);
    expect(tx.webhookDelivery.update).toHaveBeenCalledWith({
      where: { id: 'delivery-1' },
      data: { status: 'delivered', httpStatusCode: 200, attemptCount: { increment: 1 }, lastAttemptAt: expect.any(Date) },
    });
  });

  it('records status pending (not failed) and throws on a non-2xx response, to let BullMQ retry', async () => {
    const delivery = { id: 'delivery-1', payloadJson: '{}', organization: { webhookUrl: 'https://example.com/hook', webhookSecretEncrypted: 'blob' } };
    const tx = { webhookDelivery: { findUniqueOrThrow: jest.fn().mockResolvedValue(delivery), update: jest.fn() } };
    tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500 });

    await expect((worker as any).handle({ data: { deliveryId: 'delivery-1' } })).rejects.toThrow('500');
    expect(tx.webhookDelivery.update).toHaveBeenCalledWith({
      where: { id: 'delivery-1' },
      data: { status: 'pending', httpStatusCode: 500, attemptCount: { increment: 1 }, lastAttemptAt: expect.any(Date) },
    });
  });

  it('refuses (SSRF) a webhook URL resolving to an internal address, without posting', async () => {
    (dns.lookup as jest.Mock).mockResolvedValue([{ address: '169.254.169.254', family: 4 }] as any);
    const delivery = { id: 'delivery-1', payloadJson: '{}', organization: { webhookUrl: 'https://sneaky.example.com/hook', webhookSecretEncrypted: 'blob' } };
    const tx = { webhookDelivery: { findUniqueOrThrow: jest.fn().mockResolvedValue(delivery), update: jest.fn() } };
    tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn(tx));
    global.fetch = jest.fn();

    await expect((worker as any).handle({ data: { deliveryId: 'delivery-1' } })).rejects.toThrow(/non-public/i);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('marks a delivery permanently failed only once BullMQ has exhausted all retries', async () => {
    const updateMock = jest.fn();
    tenantPrisma.forTenant.mockImplementation((_ctx, fn) => fn({ webhookDelivery: { update: updateMock } }));

    await (worker as any).markFailed('delivery-1');

    expect(updateMock).toHaveBeenCalledWith({ where: { id: 'delivery-1' }, data: { status: 'failed' } });
  });
});
