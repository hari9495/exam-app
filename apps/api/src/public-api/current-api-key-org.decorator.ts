import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { TenantContext } from '@exam-platform/shared';

export const CurrentApiKeyOrg = createParamDecorator((_: unknown, ctx: ExecutionContext): TenantContext => {
  const request = ctx.switchToHttp().getRequest();
  const apiKeyOrg = request.apiKeyOrg as { organizationId: string } | undefined;
  return { organizationId: apiKeyOrg?.organizationId ?? null, isSuperAdmin: false };
});

/** The calling key (custom objects part 3): its id (null for the older company key), name and scopes. */
export interface CallingApiKey {
  id: string | null;
  name: string | null;
  scopes: string[];
}
export const CurrentApiKey = createParamDecorator((_: unknown, ctx: ExecutionContext): CallingApiKey => ctx.switchToHttp().getRequest().apiKey ?? { id: null, name: null, scopes: [] });
