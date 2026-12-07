import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { CentralGeographyService } from './central-geography.service';

@ApiTags('Admin: Central Hub geography')
@ApiBearerAuth()
@Controller('admin/central')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class CentralGeographyController {
  constructor(private readonly geography: CentralGeographyService) {}

  @Get('cities')
  @ApiOperation({
    summary: 'List cities mirrored from the Central Hub geography snapshot',
  })
  listCities() {
    return this.geography.listCities();
  }

  @Get('boroughs')
  @ApiOperation({
    summary: 'List Central Hub boroughs, optionally filtered by city',
  })
  listBoroughs(@Query('cityId') cityId?: string) {
    return this.geography.listBoroughs(cityId);
  }

  @Get('high-streets')
  @ApiOperation({
    summary:
      'Search Central Hub high streets so admin can select one instead of creating a free-text record',
  })
  listHighStreets(
    @Query('search') search?: string,
    @Query('cityId') cityId?: string,
    @Query('boroughId') boroughId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.geography.listHighStreets({
      search,
      cityId,
      boroughId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('high-streets/:id')
  @ApiOperation({ summary: 'Get one Central Hub high street with its malls' })
  getHighStreet(@Param('id') id: string) {
    return this.geography.getHighStreet(id);
  }
}
