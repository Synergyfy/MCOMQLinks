import {
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CAMPAIGN_TYPE } from '../../common/domain.constants';
import { FEATURES } from '../../config/feature-flags';
import { RotatorService } from './rotator.service';
import { TrackEventDto } from './dto/track-event.dto';

@ApiTags('Group Campaign Storefront')
@Controller('g')
export class GroupStorefrontController {
  constructor(private readonly rotators: RotatorService) {}

  @Get(':slug')
  @ApiOperation({ summary: 'Get the next item in a group campaign' })
  next(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.getGroupNext(slug, {
      tracking: { sessionId, attributionToken, device: userAgent },
    });
  }

  @Get(':slug/next')
  @ApiOperation({ summary: 'Get the next item in a group campaign' })
  nextExplicit(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.getGroupNext(slug, {
      tracking: { sessionId, attributionToken, device: userAgent },
    });
  }

  @Get(':slug/items')
  @ApiOperation({ summary: 'Get eligible items for a group campaign' })
  items(@Param('slug') slug: string) {
    this.assertEnabled();
    return this.rotators.getGroupExperience(slug);
  }

  @Post(':slug/track/:itemId/:type')
  @ApiOperation({ summary: 'Record a group campaign engagement event' })
  track(
    @Param('slug') slug: string,
    @Param('itemId') itemId: string,
    @Param('type') type: string,
    @Body() dto: TrackEventDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.trackGroupAction(slug, itemId, type, {
      email: dto.email,
      phone: dto.phone,
      duration: dto.duration,
      sessionId: dto.sessionId,
      attributionToken: dto.attributionToken,
      device: dto.device ?? userAgent,
    });
  }

  private assertEnabled(): void {
    if (!FEATURES.groupCampaigns) {
      throw new NotFoundException('Group campaigns are not enabled');
    }
  }
}

@ApiTags('Business Campaign Storefront')
@Controller('c')
export class BusinessCampaignStorefrontController {
  constructor(private readonly rotators: RotatorService) {}

  @Get(':slug')
  @ApiOperation({ summary: 'Get the next item in a business campaign' })
  next(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.getCampaignNext(slug, CAMPAIGN_TYPE.BUSINESS, {
      tracking: { sessionId, attributionToken, device: userAgent },
    });
  }

  @Get(':slug/next')
  @ApiOperation({ summary: 'Get the next item in a business campaign' })
  nextExplicit(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.getCampaignNext(slug, CAMPAIGN_TYPE.BUSINESS, {
      tracking: { sessionId, attributionToken, device: userAgent },
    });
  }

  @Get(':slug/items')
  @ApiOperation({ summary: 'Get eligible items for a business campaign' })
  items(@Param('slug') slug: string) {
    this.assertEnabled();
    return this.rotators.getCampaignExperience(
      slug,
      CAMPAIGN_TYPE.BUSINESS,
    );
  }

  @Post(':slug/track/:itemId/:type')
  @ApiOperation({ summary: 'Record a business campaign engagement event' })
  track(
    @Param('slug') slug: string,
    @Param('itemId') itemId: string,
    @Param('type') type: string,
    @Body() dto: TrackEventDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.trackCampaignAction(
      slug,
      CAMPAIGN_TYPE.BUSINESS,
      itemId,
      type,
      {
        email: dto.email,
        phone: dto.phone,
        duration: dto.duration,
        sessionId: dto.sessionId,
        attributionToken: dto.attributionToken,
        device: dto.device ?? userAgent,
      },
    );
  }

  private assertEnabled(): void {
    if (!FEATURES.businessCampaigns) {
      throw new NotFoundException('Business campaigns are not enabled');
    }
  }
}

@ApiTags('Brand Campaign Storefront')
@Controller('b')
export class BrandStorefrontController {
  constructor(private readonly rotators: RotatorService) {}

  @Get(':slug')
  @ApiOperation({ summary: 'Get the next item in a brand campaign' })
  next(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.getBrandNext(slug, {
      tracking: { sessionId, attributionToken, device: userAgent },
    });
  }

  @Get(':slug/next')
  @ApiOperation({ summary: 'Get the next item in a brand campaign' })
  nextExplicit(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.getBrandNext(slug, {
      tracking: { sessionId, attributionToken, device: userAgent },
    });
  }

  @Get(':slug/items')
  @ApiOperation({ summary: 'Get eligible items for a brand campaign' })
  items(@Param('slug') slug: string) {
    this.assertEnabled();
    return this.rotators.getBrandExperience(slug);
  }

  @Post(':slug/track/:itemId/:type')
  @ApiOperation({ summary: 'Record a brand campaign engagement event' })
  track(
    @Param('slug') slug: string,
    @Param('itemId') itemId: string,
    @Param('type') type: string,
    @Body() dto: TrackEventDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.assertEnabled();
    return this.rotators.trackBrandAction(slug, itemId, type, {
      email: dto.email,
      phone: dto.phone,
      duration: dto.duration,
      sessionId: dto.sessionId,
      attributionToken: dto.attributionToken,
      device: dto.device ?? userAgent,
    });
  }

  private assertEnabled(): void {
    if (!FEATURES.brandCampaigns) {
      throw new NotFoundException('Brand campaigns are not enabled');
    }
  }
}
