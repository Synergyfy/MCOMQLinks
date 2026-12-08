import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { QrService } from './qr.service';

@ApiTags('Public QR Resolver')
@Controller('public/q')
@Throttle({ default: { limit: 120, ttl: 60_000 } })
export class PublicQrController {
  constructor(private readonly qr: QrService) {}

  @Get(':publicCode/resolve')
  @ApiOperation({ summary: 'Resolve a managed QR code and record the scan' })
  resolve(
    @Param('publicCode') publicCode: string,
    @Query('sessionId') sessionId?: string,
  ) {
    return this.qr.resolve(publicCode, sessionId);
  }

  @Get(':publicCode/artwork.svg')
  @ApiOperation({ summary: 'Download QR artwork as SVG' })
  async svg(
    @Param('publicCode') publicCode: string,
    @Query('size') size: string | undefined,
    @Res() res: Response,
  ) {
    const artwork = await this.qr.artwork(
      publicCode,
      'svg',
      size ? Number(size) : undefined,
    );
    res
      .setHeader('Content-Type', artwork.contentType)
      .setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      .send(artwork.body);
  }

  @Get(':publicCode/artwork.png')
  @ApiOperation({ summary: 'Download QR artwork as PNG' })
  async png(
    @Param('publicCode') publicCode: string,
    @Query('size') size: string | undefined,
    @Res() res: Response,
  ) {
    const artwork = await this.qr.artwork(
      publicCode,
      'png',
      size ? Number(size) : undefined,
    );
    res
      .setHeader('Content-Type', artwork.contentType)
      .setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      .send(artwork.body);
  }
}
