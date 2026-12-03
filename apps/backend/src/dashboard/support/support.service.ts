import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BusinessScopeService } from '../../common/business-scope.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../common/audit.service';
import type { AuthenticatedUser } from '../../common/access-control';
import {
  SUPPORT_AUTHOR_ROLE,
  SUPPORT_THREAD_STATUS,
} from '../../common/domain.constants';
import {
  CreateSupportMessageDto,
  CreateSupportReplyDto,
  CreateSupportThreadDto,
  SupportMessageDto,
  UpdateSupportThreadStatusDto,
} from './dto/support.dto';

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly businessScope: BusinessScopeService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  // ─── Legacy stream (kept for compatibility) ──────────────────────────────

  async getMessages(userId?: string): Promise<SupportMessageDto[]> {
    const messages = await this.prisma.supportMessage.findMany({
      where: userId ? { userId } : {},
      orderBy: { createdAt: 'asc' },
    });

    return messages.map((msg) => this.mapMessage(msg));
  }

  async createMessage(
    data: CreateSupportMessageDto,
    userId?: string,
  ): Promise<SupportMessageDto> {
    const msg = await this.prisma.supportMessage.create({
      data: {
        text: data.text,
        sender: 'user',
        time: data.time || new Date().toLocaleString(),
        userId: userId,
        authorRole: SUPPORT_AUTHOR_ROLE.BUSINESS,
      },
    });

    return this.mapMessage(msg);
  }

  // ─── Business threads ────────────────────────────────────────────────────

  async listBusinessThreads(user: AuthenticatedUser) {
    const businessId = await this.businessScope.resolveBusinessId(user.id);
    return this.prisma.supportThread.findMany({
      where: { businessId },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
  }

  async getBusinessThread(user: AuthenticatedUser, threadId: string) {
    const businessId = await this.businessScope.resolveBusinessId(user.id);
    const thread = await this.prisma.supportThread.findFirst({
      where: { id: threadId, businessId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
    if (!thread) throw new NotFoundException('Support thread not found');
    return thread;
  }

  async createBusinessThread(
    user: AuthenticatedUser,
    dto: CreateSupportThreadDto,
  ) {
    const businessId = await this.businessScope.resolveBusinessId(user.id);
    const thread = await this.prisma.supportThread.create({
      data: {
        businessId,
        subject: dto.subject,
        status: SUPPORT_THREAD_STATUS.WAITING_SUPPORT,
        createdById: user.id,
        messages: {
          create: {
            text: dto.message,
            sender: 'user',
            authorRole: SUPPORT_AUTHOR_ROLE.BUSINESS,
            time: new Date().toLocaleString(),
            userId: user.id,
          },
        },
      },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    await this.audit.record({
      actor: user,
      action: 'SUPPORT_THREAD_CREATED',
      entityType: 'SupportThread',
      entityId: thread.id,
      businessId,
    });

    return thread;
  }

  async addBusinessReply(
    user: AuthenticatedUser,
    threadId: string,
    dto: CreateSupportReplyDto,
  ) {
    const businessId = await this.businessScope.resolveBusinessId(user.id);
    const thread = await this.prisma.supportThread.findFirst({
      where: { id: threadId, businessId },
    });
    if (!thread) throw new NotFoundException('Support thread not found');

    const message = await this.prisma.supportMessage.create({
      data: {
        threadId,
        text: dto.text,
        sender: 'user',
        authorRole: SUPPORT_AUTHOR_ROLE.BUSINESS,
        time: new Date().toLocaleString(),
        userId: user.id,
      },
    });

    await this.prisma.supportThread.update({
      where: { id: threadId },
      data: {
        status: SUPPORT_THREAD_STATUS.WAITING_SUPPORT,
        lastMessageAt: new Date(),
      },
    });

    return message;
  }

  async resolveBusinessThread(user: AuthenticatedUser, threadId: string) {
    const businessId = await this.businessScope.resolveBusinessId(user.id);
    const thread = await this.prisma.supportThread.findFirst({
      where: { id: threadId, businessId },
    });
    if (!thread) throw new NotFoundException('Support thread not found');
    return this.prisma.supportThread.update({
      where: { id: threadId },
      data: {
        status: SUPPORT_THREAD_STATUS.RESOLVED,
        resolvedAt: new Date(),
      },
    });
  }

  // ─── Admin queue ─────────────────────────────────────────────────────────

  async adminListThreads(status?: string) {
    return this.prisma.supportThread.findMany({
      where: status && status !== 'all' ? { status } : {},
      orderBy: [{ status: 'asc' }, { lastMessageAt: 'desc' }],
      include: {
        business: { select: { id: true, name: true, contactEmail: true } },
        _count: { select: { messages: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
  }

  async adminGetThread(threadId: string) {
    const thread = await this.prisma.supportThread.findUnique({
      where: { id: threadId },
      include: {
        business: { select: { id: true, name: true, contactEmail: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!thread) throw new NotFoundException('Support thread not found');
    return thread;
  }

  async adminReply(
    actor: AuthenticatedUser,
    threadId: string,
    dto: CreateSupportReplyDto,
  ) {
    const thread = await this.prisma.supportThread.findUnique({
      where: { id: threadId },
    });
    if (!thread) throw new NotFoundException('Support thread not found');

    const message = await this.prisma.supportMessage.create({
      data: {
        threadId,
        text: dto.text,
        sender: 'agent',
        authorRole: SUPPORT_AUTHOR_ROLE.SUPPORT,
        time: new Date().toLocaleString(),
        userId: actor.id,
      },
    });

    await this.prisma.supportThread.update({
      where: { id: threadId },
      data: {
        status: SUPPORT_THREAD_STATUS.WAITING_BUSINESS,
        lastMessageAt: new Date(),
      },
    });

    const business = await this.prisma.businessProfile.findUnique({
      where: { id: thread.businessId },
      select: { userId: true },
    });
    if (business?.userId) {
      await this.notifications.create({
        userId: business.userId,
        type: 'support_reply',
        title: `247GBS Support replied: ${thread.subject}`,
        body: dto.text.slice(0, 240),
        link: `/dashboard/support/${thread.id}`,
      });
    }

    await this.audit.record({
      actor,
      action: 'SUPPORT_THREAD_REPLIED',
      entityType: 'SupportThread',
      entityId: threadId,
      businessId: thread.businessId,
    });

    return message;
  }

  async adminSetStatus(
    actor: AuthenticatedUser,
    threadId: string,
    dto: UpdateSupportThreadStatusDto,
  ) {
    const thread = await this.prisma.supportThread.findUnique({
      where: { id: threadId },
    });
    if (!thread) throw new NotFoundException('Support thread not found');

    const updated = await this.prisma.supportThread.update({
      where: { id: threadId },
      data: {
        status: dto.status,
        resolvedAt:
          dto.status === SUPPORT_THREAD_STATUS.RESOLVED ? new Date() : null,
      },
    });

    await this.audit.record({
      actor,
      action: 'SUPPORT_THREAD_STATUS_CHANGED',
      entityType: 'SupportThread',
      entityId: threadId,
      businessId: thread.businessId,
      before: { status: thread.status },
      after: { status: dto.status },
      metadata: { reason: dto.reason ?? null },
    });

    return updated;
  }

  async assertThreadAccess(user: AuthenticatedUser, threadId: string) {
    const businessId = await this.businessScope.resolveBusinessId(user.id);
    const thread = await this.prisma.supportThread.findFirst({
      where: { id: threadId, businessId },
      select: { id: true },
    });
    if (!thread) throw new ForbiddenException('Support thread not found');
    return thread;
  }

  private mapMessage(msg: any): SupportMessageDto {
    return {
      id: msg.id,
      text: msg.text,
      sender: msg.sender as 'user' | 'agent',
      time: msg.time,
      userId: msg.userId ?? undefined,
      createdAt: msg.createdAt,
    };
  }
}
