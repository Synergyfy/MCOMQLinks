import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { TrackingService } from './tracking.service';
import {
  PublicLeadDto,
  PublicRedemptionDto,
  PublicTrackEventDto,
} from './dto/tracking.dto';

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
@UseGuards(ThrottlerGuard)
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
      offerId: dto.offerId,
      destinationUrl: safeDestination(dto.destinationUrl),
      device: dto.device ?? userAgent,
      userAgentHash: this.tracking.hashValue(userAgent),
      ipHash: this.tracking.hashValue(req?.ip),
      consentState: dto.consentState,
      consentVersion: dto.consentVersion,
      metadata,
    });
  }

  @Post('leads')
  @ApiOperation({ summary: 'Capture a consenting lead' })
  createLead(
    @Body() dto: PublicLeadDto,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.tracking.createLead({
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      consentState: dto.consentState,
      consentVersion: dto.consentVersion,
      source: dto.source,
      sessionId: dto.sessionId,
      attributionToken: dto.attributionToken,
      rotatorItemId: dto.rotatorItemId,
      offerId: dto.offerId,
      device: dto.device ?? userAgent,
    });
  }

  @Post('redemptions')
  @ApiOperation({ summary: 'Record a coupon redemption' })
  recordRedemption(
    @Body() dto: PublicRedemptionDto,
    @Req() req: any,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.tracking.recordPublicEvent({
      eventType: 'REDEMPTION',
      sessionId: dto.sessionId,
      attributionToken: dto.attributionToken,
      rotatorItemId: dto.rotatorItemId,
      offerId: dto.offerId,
      device: dto.device ?? userAgent,
      userAgentHash: this.tracking.hashValue(userAgent),
      ipHash: this.tracking.hashValue(req?.ip),
      metadata: dto.metadata,
    });
  }
}
