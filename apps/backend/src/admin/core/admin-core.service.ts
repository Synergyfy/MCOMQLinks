import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { RotatorCacheService } from '../../storefront/rotator/rotator-cache.service';
import { McomCentralService } from '../../mcom/central/central.service';
import type { AuthenticatedUser } from '../../common/access-control';
import { AdminUpdateBusinessDto } from './dto/admin-core.dto';

@Injectable()
export class AdminCoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly rotatorCache: RotatorCacheService,
    private readonly central: McomCentralService,
  ) {}

  // -------------------------------------------------------------------------
  // Businesses
  // -------------------------------------------------------------------------

  async listBusinesses(search?: string, status?: string) {
    return this.prisma.businessProfile.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { contactEmail: { contains: search, mode: 'insensitive' } },
                { contactPhone: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        highStreet: true,
        user: { select: { id: true, name: true, email: true, role: true } },
        _count: {
          select: {
            campaigns: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getBusiness(id: string) {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id },
      include: {
        highStreet: true,
        user: { select: { id: true, name: true, email: true, role: true } },
        campaigns: {
          include: {
            steps: { orderBy: { position: 'asc' } },
            collectionItems: {
              include: {
                includedCampaign: { select: { id: true, name: true, title: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async updateBusiness(
    user: AuthenticatedUser,
    id: string,
    dto: AdminUpdateBusinessDto,
  ) {
    const before = await this.prisma.businessProfile.findUnique({
      where: { id },
    });
    if (!before) throw new NotFoundException('Business not found');

    const updated = await this.prisma.businessProfile.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.status && !dto.subscriptionStatus
          ? { subscriptionStatus: dto.status === 'active' ? 'active' : dto.status }
          : {}),
      },
    });

    await this.audit.record({
      actor: user,
      action: 'admin.business.updated',
      entityType: 'BusinessProfile',
      entityId: id,
      businessId: id,
      before,
      after: updated,
    });

    this.rotatorCache.invalidateAll();
    return updated;
  }

  async syncBusinessFromCentral(user: AuthenticatedUser, id: string) {
    const business = await this.prisma.businessProfile.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        user: { select: { mcomUserId: true } },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    if (!business.user.mcomUserId) {
      throw new BadRequestException(
        'This business is not linked to a Central Hub identity yet, so there is no location assignment to refresh.',
      );
    }

    try {
      const accessToken = await this.central.getValidCentralToken(
        business.userId,
      );
      const userInfo = await this.central.fetchUserInfo(accessToken);
      await this.central.syncBusinessProfile(business.userId, userInfo);
    } catch (error) {
      await this.central
        .recordBusinessSyncFailure(business.userId, error)
        .catch(() => undefined);
      throw new BadRequestException(
        `Could not refresh this business from Central Hub: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    await this.audit.record({
      actor: user,
      action: 'admin.business.central_synced',
      entityType: 'BusinessProfile',
      entityId: id,
      businessId: id,
    });

    this.rotatorCache.invalidateAll();
    return this.getBusiness(id);
  }

  // -------------------------------------------------------------------------
  // Approvals and audit
  // -------------------------------------------------------------------------

  listApprovals(status?: string) {
    return this.prisma.approval.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  private async notifyBusiness(
    businessId: string | null,
    title: string,
    body: string,
    link: string,
  ) {
    if (!businessId) return;
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: { userId: true },
    });
    if (business?.userId) {
      await this.notifications.create({
        userId: business.userId,
        type: 'approval',
        title,
        body,
        link,
      });
    }
  }
}
