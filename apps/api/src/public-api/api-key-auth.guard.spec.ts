import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'crypto';
import { DEFAULT_SECURITY_POLICY, invalidateTenantSecurityPolicy } from '@exam-platform/shared';
import { ApiKeyAuthGuard, RequireApiScope } from './api-key-auth.guard';

describe('ApiKeyAuthGuard', () => {
  let guard: ApiKeyAuthGuard;
  let tenantPrisma: { forTenant: jest.Mock };

  beforeEach(() => {
    invalidateTenantSecurityPolicy('org-1');
    tenantPrisma = { forTenant: jest.fn() };
    guard = new ApiKeyAuthGuard(tenantPrisma as any);
    jest.spyOn(guard as any, 'legacyOffOn').mockResolvedValue('2999-12-31'); // before the switch-off day
  });

  function contextWithHeader(authorization: string | undefined): ExecutionContext {
    const request: any = { headers: authorization !== undefined ? { authorization } : {} };
    return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
  }

  it('throws UnauthorizedException when the Authorization header is missing', async () => {
    await expect(guard.canActivate(contextWithHeader(undefined))).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when the header is not a Bearer token', async () => {
    await expect(guard.canActivate(contextWithHeader('Basic abc123'))).rejects.toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when no organization matches the hash', async () => {
    tenantPrisma.forTenant.mockResolvedValue(null);

    await expect(guard.canActivate(contextWithHeader('Bearer pk_live_wrongkey'))).rejects.toThrow(UnauthorizedException);
    expect(tenantPrisma.forTenant).toHaveBeenCalledWith({ organizationId: null, isSuperAdmin: true }, expect.any(Function));
  });

  it('uses the same rejection message for a malformed header and a non-matching key', async () => {
    tenantPrisma.forTenant.mockResolvedValue(null);

    let malformedMessage: string | undefined;
    let noMatchMessage: string | undefined;
    try {
      await guard.canActivate(contextWithHeader('Basic abc123'));
    } catch (err) {
      malformedMessage = (err as UnauthorizedException).message;
    }
    try {
      await guard.canActivate(contextWithHeader('Bearer pk_live_wrongkey'));
    } catch (err) {
      noMatchMessage = (err as UnauthorizedException).message;
    }

    expect(malformedMessage).toBeDefined();
    expect(malformedMessage).toBe(noMatchMessage);
  });

  it('attaches request.apiKeyOrg and returns true on a valid key', async () => {
    tenantPrisma.forTenant.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'org-1' }).mockResolvedValueOnce(null); // no named key, the key's org, then no policy row
    const request: any = { headers: { authorization: 'Bearer pk_live_realkey' } };
    const context = { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(request.apiKeyOrg).toEqual({ organizationId: 'org-1' });
  });

  it('hashes the provided key with SHA-256 before querying', async () => {
    const expectedHash = createHash('sha256').update('pk_live_realkey').digest('hex');
    const captured: { where?: { apiKeyHash: string } } = {};
    tenantPrisma.forTenant.mockImplementation((_ctx, fn) =>
      fn({ apiKey: { findUnique: () => Promise.resolve(null) }, organization: { findFirst: (args: { where: { apiKeyHash: string } }) => { Object.assign(captured, args); return Promise.resolve(null); } } }),
    );

    await expect(guard.canActivate(contextWithHeader('Bearer pk_live_realkey'))).rejects.toThrow(UnauthorizedException);
    expect(captured.where?.apiKeyHash).toBe(expectedHash);
  });

  describe("the company's API IP allow-list (YX-IAM-09)", () => {
    const withList = (ip: string) => {
      tenantPrisma.forTenant
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'org-1' })
        .mockResolvedValueOnce({ ...DEFAULT_SECURITY_POLICY, ipAllowlistApi: ['203.0.113.0/24'], organizationId: 'org-1' });
      const request: any = { ip, headers: { authorization: 'Bearer pk_live_realkey' } };
      return { request, context: { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext };
    };

    it('accepts a valid key from an allowed address', async () => {
      const { request, context } = withList('203.0.113.10');
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.apiKeyOrg).toEqual({ organizationId: 'org-1' });
    });

    it('refuses a valid key from any other address with 403 and attaches nothing', async () => {
      const { request, context } = withList('192.0.2.10');
      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
      expect(request.apiKeyOrg).toBeUndefined();
    });

    it('never reaches the policy for an unknown key, so the refusal cannot be probed without a key', async () => {
      tenantPrisma.forTenant.mockResolvedValue(null);
      await expect(guard.canActivate(contextWithHeader('Bearer pk_live_wrongkey'))).rejects.toThrow(UnauthorizedException);
      expect(tenantPrisma.forTenant).toHaveBeenCalledTimes(2); // the named keys, then the older company key
    });
  });

  describe('the payroll-write scope (P11 YX-API-12)', () => {
    class Routes {
      @RequireApiScope('payroll-write')
      write() {}
    }
    const ctx = (scopes: string[]) => {
      tenantPrisma.forTenant.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'org-1', apiKeyScopes: scopes }).mockResolvedValueOnce({ ...DEFAULT_SECURITY_POLICY, organizationId: 'org-1' });
      const request: any = { ip: '203.0.113.10', headers: { authorization: 'Bearer pk_live_realkey' } };
      return { request, context: { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => Routes.prototype.write } as unknown as ExecutionContext };
    };

    it('refuses a payroll write with a key that lacks the scope', async () => {
      const { request, context } = ctx([]);
      await expect(guard.canActivate(context)).rejects.toThrow(/payroll-write/);
      expect(request.apiKeyOrg).toBeUndefined();
    });

    it('lets a key with the scope through', async () => {
      const { context } = ctx(['payroll-write']);
      await expect(guard.canActivate(context)).resolves.toBe(true);
    });
  });

  describe('PLT-15 named keys: scopes, last day and revocation', () => {
    @RequireApiScope('exams.read')
    class Exams {
      list() {}
    }
    const NOW = Date.now();
    const key = (o: Record<string, unknown> = {}) => ({ id: 'k1', organizationId: 'org-1', scopes: ['exams.read'], expiresAt: new Date(NOW + 86_400_000), revokedAt: null, lastUsedAt: new Date(NOW), ...o });
    const ctx = () => {
      const request: any = { ip: '203.0.113.10', headers: { authorization: 'Bearer yx_live_abc' } };
      return { request, context: { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => Exams.prototype.list, getClass: () => Exams } as unknown as ExecutionContext };
    };

    it('a live key with the scope of its controller gets in for its company', async () => {
      tenantPrisma.forTenant.mockResolvedValueOnce(key()).mockResolvedValueOnce({ id: 'org-1', apiKeyScopes: [] }).mockResolvedValueOnce(null);
      const { request, context } = ctx();
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.apiKeyOrg).toEqual({ organizationId: 'org-1' });
    });

    it('a key without the scope is refused with 403', async () => {
      tenantPrisma.forTenant.mockResolvedValueOnce(key({ scopes: ['candidates.read'] })).mockResolvedValueOnce({ id: 'org-1', apiKeyScopes: [] }).mockResolvedValueOnce(null);
      await expect(guard.canActivate(ctx().context)).rejects.toThrow(/exams.read/);
    });

    it.each([['revoked', { revokedAt: new Date(NOW - 1000) }], ['past its last day', { expiresAt: new Date(NOW - 1000) }]])('a %s key is refused like an unknown one (401)', async (_, o) => {
      tenantPrisma.forTenant.mockResolvedValueOnce(key(o));
      await expect(guard.canActivate(ctx().context)).rejects.toThrow(UnauthorizedException);
      expect(tenantPrisma.forTenant).toHaveBeenCalledTimes(1);
    });

    it('the older company key keeps its reads', async () => {
      tenantPrisma.forTenant.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'org-1', apiKeyScopes: [] }).mockResolvedValueOnce(null);
      await expect(guard.canActivate(ctx().context)).resolves.toBe(true);
    });
  });

  describe('answer 3048: the older company key is switched off on its day', () => {
    const legacy = () => {
      tenantPrisma.forTenant.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'org-1', apiKeyScopes: [] }).mockResolvedValueOnce(null);
      const request: any = { ip: '203.0.113.10', headers: { authorization: 'Bearer pk_live_realkey' } };
      return { request, context: { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext };
    };

    it('before the day the older key still works', async () => {
      const { request, context } = legacy();
      await expect(guard.canActivate(context)).resolves.toBe(true);
      expect(request.apiKeyOrg).toEqual({ organizationId: 'org-1' });
    });

    it('from the day it is refused with 401, saying the date and how to move to a named key', async () => {
      jest.spyOn(guard as any, 'legacyOffOn').mockResolvedValue('2000-03-03');
      const { request, context } = legacy();
      await expect(guard.canActivate(context)).rejects.toThrow('The older company API key was switched off on 3 March 2000. Create a named key in Settings › Integrations & Developers › Developers › API keys and use it instead.');
      expect(request.apiKeyOrg).toBeUndefined();
    });

    it('a named key is never affected by the day', async () => {
      jest.spyOn(guard as any, 'legacyOffOn').mockResolvedValue('2000-03-03');
      tenantPrisma.forTenant.mockResolvedValueOnce({ id: 'k1', organizationId: 'org-1', scopes: [], expiresAt: new Date(Date.now() + 86_400_000), revokedAt: null, lastUsedAt: new Date() }).mockResolvedValueOnce({ id: 'org-1' }).mockResolvedValueOnce(null);
      const request: any = { ip: '203.0.113.10', headers: { authorization: 'Bearer yx_live_abc' } };
      await expect(guard.canActivate({ switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext)).resolves.toBe(true);
    });
  });
});

