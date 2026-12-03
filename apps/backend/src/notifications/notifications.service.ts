import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from './email.service';

export interface CreateNotification {
  userId: string;
  type?: string;
  title: string;
  body?: string;
  link?: string;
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
      },
    });

    await this.email.send({
      userId: input.userId,
      subject: input.title,
      body: input.body ?? input.title,
      link: input.link,
    });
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
