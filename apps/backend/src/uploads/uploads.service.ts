import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { createHash } from 'crypto';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  originalname?: string;
  size?: number;
}

type StorageMode = 'local' | 'cloudinary';

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Production writes to Cloudinary; local development stores the bytes in
   * Postgres so no external account or local folder is required. Set
   * IMAGE_STORAGE to explicitly override the mode.
   */
  private storageMode(): StorageMode {
    const configured = (process.env.IMAGE_STORAGE || '').trim().toLowerCase();
    if (configured === 'local' || configured === 'cloudinary') {
      return configured;
    }
    const hasCloudinaryCredentials = Boolean(
      process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET,
    );
    return process.env.NODE_ENV === 'production' || hasCloudinaryCredentials
      ? 'cloudinary'
      : 'local';
  }

  async store(file: UploadedImage, request?: Request) {
    if (this.storageMode() === 'cloudinary') {
      const url = await this.uploadToCloudinary(file);
      return { url, provider: 'cloudinary' as const };
    }

    const stored = await this.prisma.storedImage.create({
      data: {
        data: file.buffer,
        mimeType: file.mimetype,
        size: file.size ?? file.buffer.length,
        filename: file.originalname || null,
      },
    });

    return {
      id: stored.id,
      url: `${this.publicBaseUrl(request)}/uploads/${stored.id}`,
      provider: 'local' as const,
    };
  }

  findLocalImage(id: string) {
    return this.prisma.storedImage.findUnique({ where: { id } });
  }

  private publicBaseUrl(request?: Request): string {
    const configured =
      process.env.UPLOADS_PUBLIC_BASE_URL || process.env.API_PUBLIC_URL;
    if (configured) {
      return configured.replace(/\/+$/, '');
    }
    if (request) {
      return `${request.protocol}://${request.get('host')}`;
    }
    return '';
  }

  private requiredEnv(name: string): string {
    const value = (process.env[name] || '').trim();
    if (!value) {
      throw new InternalServerErrorException(
        `${name} is required when IMAGE_STORAGE=cloudinary`,
      );
    }
    return value;
  }

  private async uploadToCloudinary(file: UploadedImage): Promise<string> {
    const cloudName = this.requiredEnv('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.requiredEnv('CLOUDINARY_API_KEY');
    const apiSecret = this.requiredEnv('CLOUDINARY_API_SECRET');
    const folder = (process.env.CLOUDINARY_FOLDER || 'mcom-links').trim();
    const timestamp = Math.floor(Date.now() / 1000);

    // Cloudinary signed upload: SHA-1 of the alphabetically sorted parameters
    // followed by the API secret.
    const signature = createHash('sha1')
      .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
      .digest('hex');

    const form = new FormData();
    form.append(
      'file',
      `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
    );
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', folder);
    form.append('signature', signature);

    let response: Response;
    try {
      response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
        { method: 'POST', body: form },
      );
    } catch (error) {
      this.logger.error(
        `Cloudinary upload failed: ${(error as Error).message}`,
      );
      throw new InternalServerErrorException('Image upload failed');
    }

    const body = (await response.json().catch(() => ({}))) as {
      secure_url?: string;
      error?: { message?: string };
    };

    if (!response.ok || !body.secure_url) {
      this.logger.error(
        `Cloudinary rejected upload (${response.status}): ${
          body.error?.message || 'unknown error'
        }`,
      );
      throw new InternalServerErrorException('Image upload failed');
    }

    return body.secure_url;
  }
}
