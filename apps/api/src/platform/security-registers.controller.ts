import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUserId } from '../auth/current-user-id.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';
import { RequirePermissions } from '../rbac/permissions.decorator';
import { PlatformStaffGuard } from './platform-staff.guard';
import { SubProcessorDto, SubProcessorRemoveDto, VulnerabilityCloseDto, VulnerabilityDto } from './security-registers.dto';
import { SecurityRegistersService } from './security-registers.service';

// W-021 YX-SECOPS-05 / YX-SECOPS-09: staff only, behind the Security lead's incidents key (answer 1058).
@Controller('platform/security')
@UseGuards(JwtAuthGuard, PlatformStaffGuard, PermissionsGuard)
export class SecurityRegistersController {
  constructor(private readonly registers: SecurityRegistersService) {}

  @Get('vulnerabilities')
  @RequirePermissions('platform.incidents.manage')
  vulnerabilities() {
    return this.registers.vulnerabilities();
  }

  @Post('vulnerabilities')
  @RequirePermissions('platform.incidents.manage')
  record(@CurrentUserId() actor: string, @Body() dto: VulnerabilityDto) {
    return this.registers.recordVulnerability(actor, dto);
  }

  @Post('vulnerabilities/:id/close')
  @HttpCode(200)
  @RequirePermissions('platform.incidents.manage')
  close(@CurrentUserId() actor: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: VulnerabilityCloseDto) {
    return this.registers.closeVulnerability(actor, id, dto);
  }

  @Post('sub-processors')
  @RequirePermissions('platform.incidents.manage')
  add(@CurrentUserId() actor: string, @Body() dto: SubProcessorDto) {
    return this.registers.addSubProcessor(actor, dto);
  }

  @Post('sub-processors/:id/remove')
  @HttpCode(200)
  @RequirePermissions('platform.incidents.manage')
  remove(@CurrentUserId() actor: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubProcessorRemoveDto) {
    return this.registers.removeSubProcessor(actor, id, dto.removedOn);
  }
}

/** YX-SECOPS-09: the published sub-processor list (APX-G), for anyone (IP-throttled by the app-wide guard). */
@Controller('public/sub-processors')
export class PublicSubProcessorsController {
  constructor(private readonly registers: SecurityRegistersService) {}

  @Get()
  list() {
    return this.registers.subProcessors();
  }
}
