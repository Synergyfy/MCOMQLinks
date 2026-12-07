import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';
import { FEATURES } from '../config/feature-flags';

export interface EmailNotification {
  userId: string;
  subject: string;
  body: string;
  link?: string;
}

/**
 * Feature-flagged email hook. When FEATURE_EMAIL_NOTIFICATIONS is enabled and
 * EMAIL_WEBHOOK_URL is configured, notifications are POSTed to the mail
 * provider. Without a provider this is a no-op so in-app notifications keep
 * working in every environment.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly prisma: PrismaService) {}

  async send(input: EmailNotification): Promise<void> {
    if (!FEATURES.emailNotifications) return;

    const url = process.env.EMAIL_WEBHOOK_URL;
    if (!url) {
      this.logger.debug('Email notifications enabled without EMAIL_WEBHOOK_URL');
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { email: true, name: true },
    });
    if (!user?.email) return;

    try {
      await axios.post(
        url,
        {
          to: user.email,
          name: user.name,
          subject: input.subject,
          text: input.body,
          link: input.link,
        },
        { timeout: 10000 },
      );
    } catch (error) {
      this.logger.warn(
        `Email notification failed for ${user.email}: ${(error as Error).message}`,
      );
    }
  }
}
