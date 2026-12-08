import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { TrackingService } from './tracking.service';
import { PublicTrackEventDto } from './dto/tracking.dto';

function safeDestination(value?: string): string | null {
  if (!value) return null;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
}

@ApiTags('Public Tracking')
@Controller('public')
@UseGuards(OptionalJwtAuthGuard)
@Throttle({ default: { limit: 120, ttl: 60_000 } })
export class PublicTrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Post('tracking/events')
  @ApiOperation({ summary: 'Record a canonical public tracking event' })
  recordEvent(
    @Body() dto: PublicTrackEventDto,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    const metadata = { ...(dto.metadata ?? {}) };
    if (dto.action) metadata.action = dto.action;

    return this.tracking.recordPublicEvent({
      eventKey: dto.eventKey,
      eventType: dto.eventType,
      occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : undefined,
      sessionId: dto.sessionId,
      attributionToken: dto.attributionToken,
      rotatorItemId: dto.rotatorItemId,
      campaignId: dto.campaignId,
      destinationUrl: safeDestination(dto.destinationUrl),
      device: dto.device ?? userAgent,
      userAgentHash: this.tracking.hashValue(userAgent),
      ipHash: this.tracking.hashValue(req?.ip),
      consentState: dto.consentState,
      consentVersion: dto.consentVersion,
      customerUserId: req?.user?.id ?? null,
      metadata,
    });
  }
}
