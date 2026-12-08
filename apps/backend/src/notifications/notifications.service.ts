import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from './email.service';

export interface CreateNotification {
  userId: string;
  type?: string;
  title: string;
  body?: string;
  link?: string;
  dedupeKey?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  async create(input: CreateNotification): Promise<void> {
    await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type ?? 'info',
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey ?? null,
      },
    });

    await this.email.send({
      userId: input.userId,
      subject: input.title,
      body: input.body ?? input.title,
      link: input.link,
    });
  }

  /**
   * Creates a notification unless the dedupe key already exists. Used by the
   * Phase 5 reminder job so reruns do not spam the same user.
   */
  async createOnce(input: CreateNotification): Promise<boolean> {
    if (input.dedupeKey) {
      const existing = await this.prisma.notification.findUnique({
        where: { dedupeKey: input.dedupeKey },
        select: { id: true },
      });
      if (existing) return false;
    }

    try {
      await this.create(input);
      return true;
    } catch (error: any) {
      if (error?.code === 'P2002') return false;
      throw error;
    }
  }

  async createMany(inputs: CreateNotification[]): Promise<void> {
    if (inputs.length === 0) return;
    await this.prisma.notification.createMany({
      data: inputs.map((input) => ({
        userId: input.userId,
        type: input.type ?? 'info',
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey ?? null,
      })),
    });

    await Promise.all(
      inputs.map((input) =>
        this.email.send({
          userId: input.userId,
          subject: input.title,
          body: input.body ?? input.title,
          link: input.link,
        }),
      ),
    );
  }

  list(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async markRead(userId: string, id: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
