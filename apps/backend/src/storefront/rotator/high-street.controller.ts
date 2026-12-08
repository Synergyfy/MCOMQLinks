import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RotatorService } from './rotator.service';
import { TrackEventDto } from './dto/track-event.dto';

@ApiTags('High Street Storefront')
@Controller('h')
export class HighStreetController {
  constructor(private readonly rotators: RotatorService) {}

  @Get(':slug')
  @ApiOperation({
    summary: 'Get the next item in the High Street rotator',
  })
  next(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.rotators.getNext(slug, {
      tracking: {
        sessionId,
        attributionToken,
        device: userAgent,
      },
    });
  }

  @Get(':slug/next')
  @ApiOperation({
    summary: 'Get the next item in the High Street rotator',
  })
  nextExplicit(
    @Param('slug') slug: string,
    @Query('sessionId') sessionId?: string,
    @Query('a') attributionToken?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.rotators.getNext(slug, {
      tracking: {
        sessionId,
        attributionToken,
        device: userAgent,
      },
    });
  }

  @Get(':slug/items')
  @ApiOperation({
    summary: 'Get the currently eligible items for browsing/preview',
  })
  items(@Param('slug') slug: string) {
    return this.rotators.getExperience(slug);
  }

  @Post(':slug/track/:itemId/:type')
  @ApiOperation({ summary: 'Record a customer engagement event' })
  track(
    @Param('slug') slug: string,
    @Param('itemId') itemId: string,
    @Param('type') type: string,
    @Body() dto: TrackEventDto,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.rotators.trackAction(slug, itemId, type, {
      email: dto.email,
      phone: dto.phone,
      duration: dto.duration,
      sessionId: dto.sessionId,
      attributionToken: dto.attributionToken,
      device: dto.device ?? userAgent,
    });
  }
}
