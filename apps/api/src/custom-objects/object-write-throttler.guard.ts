import { ExecutionContext, Injectable } from '@nestjs/common';
import { FailOpenThrottlerGuard } from '../fail-open-throttler.guard';

// Item 103 (design note §5): record writes are limited per company, not per caller IP. Runs after JwtAuthGuard (the
// signed-in user carries the company); the routes skip the app-wide IP tier so the two do not double up.
@Injectable()
export class ObjectWriteThrottlerGuard extends FailOpenThrottlerGuard {
  protected async shouldSkip(_context: ExecutionContext): Promise<boolean> {
    return false;
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    return req.user?.organizationId ? `company:${req.user.organizationId}` : req.ip;
  }
}
