import { Controller, Get, Param, Query } from '@nestjs/common';
import { StorefrontService } from './storefront.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

@ApiTags('Consumer Storefront')
@Controller('r')
export class StorefrontController {
  constructor(private readonly storefrontService: StorefrontService) {}

  @Get(':locationId/pool')
  @ApiOperation({
    summary: 'Get the eligible offer pool for a location (Rotator)',
  })
  @ApiResponse({ status: 200, description: 'The ordered pool of offers.' })
  async pool(@Param('locationId') locationId: string) {
    return this.storefrontService.getOfferPool(locationId);
  }

  @Get(':locationId')
  @ApiOperation({
    summary: 'Get the next offer for a physical location (Rotator)',
  })
  @ApiResponse({ status: 200, description: 'The next offer in sequence.' })
  async rotate(@Param('locationId') locationId: string) {
    return this.storefrontService.getNextOffer(locationId);
  }

  @Get(':locationId/track/:offerId/:type')
  @ApiOperation({ summary: 'Track an engagement event (CLICK, CLAIM, etc.)' })
  async track(
    @Param('locationId') locationId: string,
    @Param('offerId') offerId: string,
    @Param('type') type: string,
    @Query('email') email?: string,
    @Query('phone') phone?: string,
    @Query('duration') duration?: string,
  ) {
    const parsedDuration =
      duration !== undefined && duration !== ''
        ? Number(duration)
        : undefined;

    return this.storefrontService.trackAction(
      locationId,
      offerId,
      type.toUpperCase(),
      {
        email,
        phone,
        duration:
          parsedDuration !== undefined && Number.isFinite(parsedDuration)
            ? parsedDuration
            : undefined,
      },
    );
  }

  @Get('offer/:offerId')
  @ApiOperation({ summary: 'Get details for a specific offer' })
  async getOffer(@Param('offerId') offerId: string) {
    return this.storefrontService.getOfferById(offerId);
  }
}
