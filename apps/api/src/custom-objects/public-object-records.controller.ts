import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsInt, IsObject, Min } from 'class-validator';
import { TenantContext } from '@exam-platform/shared';
import { ApiKeyAuthGuard } from '../public-api/api-key-auth.guard';
import { PublicApiThrottlerGuard } from '../public-api/public-api-throttler.guard';
import { CurrentApiKey, CurrentApiKeyOrg, type CallingApiKey } from '../public-api/current-api-key-org.decorator';
import { PaginationQueryDto } from '../public-api/dto/pagination-query.dto';
import { ApiUsageInterceptor } from '../api-usage/api-usage.interceptor';
import { PUBLIC_API_THROTTLE } from '../rate-limit-tiers';
import { SkipGlobalThrottle } from '../fail-open-throttler.guard';
import { CustomObjectsService } from './custom-objects.service';
import { RecordWriteDto } from './custom-objects.controller';

class ApiPatchDto {
  @IsObject()
  values!: Record<string, unknown>;

  @IsInt() @Min(1)
  version!: number;
}

/**
 * Custom objects part 3 (design §5, Public API): GET/POST/PATCH /api/v1/public/objects/:key/records behind a named key
 * whose scopes list the object and action (obj.<key>.view / create / edit). The service checks the scope per object.
 */
@Controller('public/objects/:key/records')
@UseGuards(ApiKeyAuthGuard, PublicApiThrottlerGuard)
@UseInterceptors(ApiUsageInterceptor)
@Throttle(PUBLIC_API_THROTTLE)
@SkipGlobalThrottle()
export class PublicObjectRecordsController {
  constructor(private readonly objects: CustomObjectsService) {}

  @Get()
  list(@CurrentApiKeyOrg() tenant: TenantContext, @CurrentApiKey() k: CallingApiKey, @Param('key') key: string, @Query() q: PaginationQueryDto) {
    return this.objects.apiRecords(tenant, k, key.slice(0, 40), Number(q.page ?? 1), Number(q.pageSize ?? 50));
  }

  @Get(':id')
  get(@CurrentApiKeyOrg() tenant: TenantContext, @CurrentApiKey() k: CallingApiKey, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.objects.apiRecord(tenant, k, key.slice(0, 40), id);
  }

  @Post()
  create(@CurrentApiKeyOrg() tenant: TenantContext, @CurrentApiKey() k: CallingApiKey, @Param('key') key: string, @Body() dto: RecordWriteDto) {
    return this.objects.apiCreate(tenant, k, key.slice(0, 40), dto.values);
  }

  @Patch(':id')
  update(@CurrentApiKeyOrg() tenant: TenantContext, @CurrentApiKey() k: CallingApiKey, @Param('key') key: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApiPatchDto) {
    return this.objects.apiUpdate(tenant, k, key.slice(0, 40), id, { values: dto.values, version: dto.version });
  }
}
