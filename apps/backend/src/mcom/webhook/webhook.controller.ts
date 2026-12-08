import {
  Controller,
  HttpCode,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiExcludeController, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { verifyWebhookSignature } from './webhook.signature';
import { WebhookService } from './webhook.service';

// Raw body handling: the global body-parser routing in main.ts sends the
// lifecycle and profile/membership webhook routes an express.raw() buffer so
// the HMAC signature can be verified byte-for-byte.
@ApiExcludeController()
@SkipThrottle()
@Controller()
export class WebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  @Post('api/v1/mcom/webhook')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive lifecycle webhooks from MCOM Central' })
  async handle(@Req() req: Request) {
    const payload = this.verify(req);
    await this.webhookService.handleEvent(payload);
    return { received: true };
  }

  /**
   * Configure this URL as the app's "Profile Update Endpoint" in MCOM Console.
   * Accepts `profile.updated` and `profile.deleted`.
   */
  @Post('webhooks/profile-updated')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive profile.updated / profile.deleted events' })
  async handleProfile(@Req() req: Request) {
    const payload = this.verify(req);
    await this.webhookService.handleProfileEvent(payload);
    return { received: true };
  }

  /**
   * Configure this URL as the app's "Membership Update Endpoint" in MCOM
   * Console. Accepts `membership.updated`.
   */
  @Post('webhooks/membership-updated')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive membership.updated events' })
  async handleMembership(@Req() req: Request) {
    const payload = this.verify(req);
    await this.webhookService.handleMembershipEvent(payload);
    return { received: true };
  }

  private verify(req: Request): {
    event?: string;
    platform?: string;
    timestamp?: string;
    data?: Record<string, any>;
  } {
    const rawBody = req.body as Buffer;
    const signature = req.headers['x-mcom-webhook-signature'] as
      | string
      | undefined;
    const secret = process.env.MCOM_WEBHOOK_SECRET || '';

    if (
      !Buffer.isBuffer(rawBody) ||
      !verifyWebhookSignature(rawBody, signature || '', secret)
    ) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    return JSON.parse(rawBody.toString('utf8'));
  }
}
