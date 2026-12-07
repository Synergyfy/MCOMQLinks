import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { GetUser } from '../../auth/get-user.decorator';
import type { AuthenticatedUser } from '../../common/access-control';
import { BusinessAuditService } from './business-audit.service';

@ApiTags('Business Audit')
@ApiBearerAuth()
@Controller('dashboard/audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('BUSINESS')
export class BusinessAuditController {
  constructor(private readonly audit: BusinessAuditService) {}

  @Get()
  list(
    @GetUser() user: AuthenticatedUser,
    @Query('entityType') entityType?: string,
    @Query('limit') limit?: string,
  ) {
    return this.audit.list(user, {
      entityType,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
