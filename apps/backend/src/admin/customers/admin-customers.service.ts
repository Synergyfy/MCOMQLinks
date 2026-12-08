import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import type { AuthenticatedUser } from '../../common/access-control';

@Injectable()
export class AdminCustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: {
    search?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) {
    const take = Math.min(Math.max(Number(query.pageSize) || 20, 1), 100);
    const skip = (Math.max(Number(query.page) || 1, 1) - 1) * take;
    const where: any = {};
    if (query.status && query.status !== 'all') {
      where.status = query.status;
    }
    if (query.search) {
      where.OR = [
        { displayName: { contains: query.search, mode: 'insensitive' } },
        { user: { email: { contains: query.search, mode: 'insensitive' } } },
        { user: { name: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const [customers, total] = await Promise.all([
      this.prisma.customerProfile.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip,
        include: {
          user: { select: { id: true, email: true, name: true } },
          _count: {
            select: {
              businessFollows: true,
              groupFollows: true,
            },
          },
        },
      }),
      this.prisma.customerProfile.count({ where }),
    ]);

    return {
      items: customers.map((row) => ({
        id: row.id,
        userId: row.userId,
        email: row.user?.email ?? null,
        name: row.user?.name ?? null,
        displayName: row.displayName,
        status: row.status,
        analyticsOptIn: row.analyticsOptIn,
        marketingOptIn: row.marketingOptIn,
        counts: {
          businessFollows: row._count.businessFollows,
          groupFollows: row._count.groupFollows,
        },
        createdAt: row.createdAt,
      })),
      total,
      page: Math.max(Number(query.page) || 1, 1),
      pageSize: take,
    };
  }

  async get(id: string) {
    const customer = await this.prisma.customerProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, email: true, name: true, createdAt: true },
        },
        consents: { orderBy: { createdAt: 'desc' }, take: 50 },
        businessFollows: {
          orderBy: { createdAt: 'desc' },
          include: { business: { select: { id: true, name: true } } },
        },
        groupFollows: {
          orderBy: { createdAt: 'desc' },
          include: { group: { select: { id: true, name: true } } },
        },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    return customer;
  }

  async setStatus(
    actor: AuthenticatedUser,
    id: string,
    status: string,
    reason?: string,
  ) {
    // `deleted` is only reachable through the audited delete endpoint, never a
    // status toggle, so the anonymisation steps cannot be skipped.
    if (!['active', 'suspended'].includes(status)) {
      throw new BadRequestException('Invalid customer status');
    }
    const customer = await this.prisma.customerProfile.findUnique({
      where: { id },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const updated = await this.prisma.customerProfile.update({
      where: { id },
      data: { status },
    });

    await this.audit.record({
      actor,
      action: 'CUSTOMER_STATUS_CHANGED',
      entityType: 'CustomerProfile',
      entityId: id,
      before: { status: customer.status },
      after: { status },
      metadata: { reason: reason ?? null },
    });

    return updated;
  }

  async dashboardCounts() {
    const [total, active, suspended] = await Promise.all([
      this.prisma.customerProfile.count(),
      this.prisma.customerProfile.count({ where: { status: 'active' } }),
      this.prisma.customerProfile.count({ where: { status: 'suspended' } }),
    ]);
    return { total, active, suspended };
  }
}
