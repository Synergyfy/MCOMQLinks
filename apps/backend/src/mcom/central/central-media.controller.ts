import {
  Controller,
  Get,
  Logger,
  NotFoundException,
  Param,
  Res,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { McomCentralService } from './central.service';

/**
 * Public proxy for Central-hosted uploads.
 *
 * CHS `/uploads` requires a Bearer token, so a browser <img> cannot render a
 * business logo directly. This route lets MCOM Links serve the bytes from its
 * own origin while the backend reads them with a `central:read` service token.
 */
@ApiExcludeController()
@Controller('api/v1/mcom/media')
export class CentralMediaController {
  private readonly logger = new Logger(CentralMediaController.name);

  constructor(private readonly central: McomCentralService) {}

  @Get(':filename')
  serveRoot(
    @Param('filename') filename: string,
    @Res() response: Response,
  ) {
    return this.serve(filename, response);
  }

  @Get(':folder/:filename')
  serveNested(
    @Param('folder') folder: string,
    @Param('filename') filename: string,
    @Res() response: Response,
  ) {
    return this.serve(`${folder}/${filename}`, response);
  }

  private async serve(relativePath: string, response: Response) {
    const segments = relativePath.split('/').filter(Boolean);
    if (
      segments.length === 0 ||
      segments.some(
        (segment) =>
          segment === '.' ||
          segment === '..' ||
          !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(segment),
      )
    ) {
      throw new NotFoundException('Media not found');
    }

    let media: { buffer: Buffer; contentType: string };
    try {
      media = await this.central.fetchEcosystemMedia(segments.join('/'));
    } catch (error) {
      this.logger.warn(
        `Could not proxy Central media "${segments.join('/')}": ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw new NotFoundException('Media not found');
    }

    response.setHeader('Content-Type', media.contentType);
    response.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    response.send(media.buffer);
  }
}
