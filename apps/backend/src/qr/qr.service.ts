import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'crypto';
import * as QRCodeLib from 'qrcode';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import { BusinessScopeService } from '../common/business-scope.service';
import { TrackingService } from '../tracking/tracking.service';
import type { AuthenticatedUser } from '../common/access-control';
import {
  CAMPAIGN_TYPE,
  DYNAMIC_LINK_STATUS,
  QR_DESTINATION_TYPE,
  QR_STATUS,
} from '../common/domain.constants';
import { signAttribution } from '../common/signed-attribution';
import type {
  ChangeQrDestinationDto,
  CreateQrCodeDto,
  QrLifecycleDto,
  QrListQueryDto,
  UpdateQrCodeDto,
} from './qr.dto';

const PUBLIC_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PUBLIC_CODE_LENGTH = 12;

export interface QrTargetResolution {
  destinationType: string;
  targetId: string;
  path: string | null;
  name: string;
  active: boolean;
  reasonCode: string | null;
  message: string | null;
}

export interface QrResolveResult {
  qrCodeId: string | null;
  publicCode: string;
  label: string | null;
  destination: { type: string; path: string } | null;
  attribution: {
    sessionId: string;
    token: string | null;
    expiresAt: string;
  } | null;
  fallback: { type: string; message: string } | null;
}

@Injectable()
export class QrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: BusinessScopeService,
    private readonly tracking: TrackingService,
  ) {}

  // -------------------------------------------------------------------------
  // Admin management
  // -------------------------------------------------------------------------

  async list(query: QrListQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const where: Prisma.QRCodeWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.destinationType
        ? { destinationType: query.destinationType }
        : {}),
      ...(query.highStreetId ? { highStreetId: query.highStreetId } : {}),
      ...(query.groupId ? { groupId: query.groupId } : {}),
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
      ...(query.brandId ? { brandId: query.brandId } : {}),
      ...(query.businessId
        ? { assignedBusinessId: query.businessId }
        : {}),
      ...(query.search
        ? {
            OR: [
              { label: { contains: query.search, mode: 'insensitive' } },
              { publicCode: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.qRCode.findMany({
        where,
        include: { currentDynamicLink: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.qRCode.count({ where }),
    ]);

    return {
      items: items.map((item) => this.decorate(item)),
      total,
      page,
      limit,
    };
  }

  async get(id: string) {
    const qr = await this.prisma.qRCode.findUnique({
      where: { id },
      include: {
        currentDynamicLink: true,
        links: { orderBy: { version: 'desc' } },
      },
    });
    if (!qr) throw new NotFoundException('QR code not found');
    return this.decorate(qr);
  }

  async create(
    user: AuthenticatedUser,
    dto: CreateQrCodeDto,
    sourceKey?: string,
  ) {
    const target = await this.loadTarget(
      dto.destinationType,
      dto.targetId,
      false,
    );
    if (!target.name) {
      throw new BadRequestException('Destination target not found');
    }
    if (target.reasonCode === 'TARGET_MISSING') {
      throw new BadRequestException('Destination target not found');
    }

    if (dto.assignedBusinessId) {
      const business = await this.prisma.businessProfile.findUnique({
        where: { id: dto.assignedBusinessId },
        select: { id: true },
      });
      if (!business) throw new BadRequestException('Assigned business not found');
    }

    const publicCode = await this.uniquePublicCode();
    const columns = this.targetColumns(dto.destinationType, dto.targetId);

    const created = await this.prisma.$transaction(async (tx) => {
      const qr = await tx.qRCode.create({
        data: {
          publicCode,
          sourceKey: sourceKey ?? null,
          label: dto.label,
          destinationType: dto.destinationType,
          ...columns,
          assignedBusinessId: dto.assignedBusinessId ?? null,
          status: QR_STATUS.DRAFT,
          metadata: dto.metadata ?? null,
          createdById: user.id,
        },
      });

      const link = await tx.dynamicLink.create({
        data: {
          qrCodeId: qr.id,
          version: 1,
          targetType: dto.destinationType,
          targetId: dto.targetId,
          destinationPath: target.path ?? '',
          status: DYNAMIC_LINK_STATUS.ACTIVE,
          createdById: user.id,
        },
      });

      return tx.qRCode.update({
        where: { id: qr.id },
        data: { currentDynamicLinkId: link.id },
        include: { currentDynamicLink: true },
      });
    });

    await this.audit.record({
      actor: user,
      action: 'QR_CREATE',
      entityType: 'QRCode',
      entityId: created.id,
      after: {
        publicCode: created.publicCode,
        label: created.label,
        destinationType: created.destinationType,
        targetId: dto.targetId,
      },
    });

    return this.decorate(created);
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateQrCodeDto) {
    const before = await this.requireQr(id);
    if (dto.assignedBusinessId) {
      const business = await this.prisma.businessProfile.findUnique({
        where: { id: dto.assignedBusinessId },
        select: { id: true },
      });
      if (!business) throw new BadRequestException('Assigned business not found');
    }

    const updated = await this.prisma.qRCode.update({
      where: { id },
      data: {
        ...(dto.label !== undefined ? { label: dto.label } : {}),
        ...(dto.assignedBusinessId !== undefined
          ? { assignedBusinessId: dto.assignedBusinessId || null }
          : {}),
      },
      include: { currentDynamicLink: true },
    });

    await this.audit.record({
      actor: user,
      action: 'QR_UPDATE',
      entityType: 'QRCode',
      entityId: id,
      before: { label: before.label, assignedBusinessId: before.assignedBusinessId },
      after: {
        label: updated.label,
        assignedBusinessId: updated.assignedBusinessId,
      },
    });

    return this.decorate(updated);
  }

  async changeDestination(
    user: AuthenticatedUser,
    id: string,
    dto: ChangeQrDestinationDto,
  ) {
    const qr = await this.requireQr(id);
    if (qr.status === QR_STATUS.RETIRED) {
      throw new BadRequestException('Retired QR codes cannot be changed');
    }

    const target = await this.loadTarget(
      dto.destinationType,
      dto.targetId,
      qr.status === QR_STATUS.ACTIVE,
    );
    if (target.reasonCode === 'TARGET_MISSING') {
      throw new BadRequestException('Destination target not found');
    }
    if (qr.status === QR_STATUS.ACTIVE && !target.active) {
      throw new BadRequestException(
        target.message ?? 'Destination target is not active',
      );
    }

    const columns = this.targetColumns(dto.destinationType, dto.targetId);
    const updated = await this.prisma.$transaction(async (tx) => {
      const current = await tx.dynamicLink.findFirst({
        where: { qrCodeId: id },
        orderBy: { version: 'desc' },
      });

      if (current) {
        await tx.dynamicLink.update({
          where: { id: current.id },
          data: { status: DYNAMIC_LINK_STATUS.SUPERSEDED },
        });
      }

      const link = await tx.dynamicLink.create({
        data: {
          qrCodeId: id,
          version: (current?.version ?? 0) + 1,
          targetType: dto.destinationType,
          targetId: dto.targetId,
          destinationPath: target.path ?? '',
          status: DYNAMIC_LINK_STATUS.ACTIVE,
          reason: dto.reason ?? null,
          createdById: user.id,
        },
      });

      return tx.qRCode.update({
        where: { id },
        data: {
          destinationType: dto.destinationType,
          ...columns,
          currentDynamicLinkId: link.id,
        },
        include: { currentDynamicLink: true },
      });
    });

    await this.audit.record({
      actor: user,
      action: 'QR_DESTINATION_CHANGE',
      entityType: 'QRCode',
      entityId: id,
      before: {
        destinationType: qr.destinationType,
        highStreetId: qr.highStreetId,
        groupId: qr.groupId,
        campaignId: qr.campaignId,
        brandId: qr.brandId,
        promotionalItemId: qr.promotionalItemId,
        destinationPath: qr.currentDynamicLink?.destinationPath ?? null,
      },
      after: {
        destinationType: dto.destinationType,
        targetId: dto.targetId,
        destinationPath: target.path,
      },
      metadata: { reason: dto.reason ?? null },
    });

    return this.decorate(updated);
  }

  async activate(user: AuthenticatedUser, id: string) {
    const qr = await this.requireQr(id);
    if (qr.status === QR_STATUS.RETIRED) {
      throw new BadRequestException('Retired QR codes cannot be activated');
    }
    const target = await this.loadTarget(
      qr.destinationType,
      this.targetIdFromQr(qr),
      true,
    );
    if (!target.active) {
      throw new BadRequestException(
        target.message ?? 'Destination target is not active',
      );
    }

    const updated = await this.prisma.qRCode.update({
      where: { id },
      data: {
        status: QR_STATUS.ACTIVE,
        activatedById: user.id,
        activatedAt: new Date(),
        pausedAt: null,
        pauseReason: null,
      },
      include: { currentDynamicLink: true },
    });

    await this.audit.record({
      actor: user,
      action: 'QR_ACTIVATE',
      entityType: 'QRCode',
      entityId: id,
      before: { status: qr.status },
      after: { status: updated.status },
    });
    return this.decorate(updated);
  }

  async pause(user: AuthenticatedUser, id: string, dto: QrLifecycleDto) {
    const qr = await this.requireQr(id);
    if (qr.status === QR_STATUS.RETIRED) {
      throw new BadRequestException('Retired QR codes cannot be paused');
    }
    const updated = await this.prisma.qRCode.update({
      where: { id },
      data: {
        status: QR_STATUS.PAUSED,
        pausedAt: new Date(),
        pauseReason: dto.reason ?? null,
      },
      include: { currentDynamicLink: true },
    });
    await this.audit.record({
      actor: user,
      action: 'QR_PAUSE',
      entityType: 'QRCode',
      entityId: id,
      before: { status: qr.status },
      after: { status: updated.status },
      metadata: { reason: dto.reason ?? null },
    });
    return this.decorate(updated);
  }

  async resume(user: AuthenticatedUser, id: string) {
    return this.activate(user, id);
  }

  async retire(user: AuthenticatedUser, id: string, dto: QrLifecycleDto) {
    const qr = await this.requireQr(id);
    if (qr.status === QR_STATUS.RETIRED) return this.decorate(qr);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.dynamicLink.updateMany({
        where: { qrCodeId: id, status: { not: DYNAMIC_LINK_STATUS.RETIRED } },
        data: { status: DYNAMIC_LINK_STATUS.RETIRED },
      });
      return tx.qRCode.update({
        where: { id },
        data: {
          status: QR_STATUS.RETIRED,
          retiredAt: new Date(),
          pauseReason: dto.reason ?? qr.pauseReason,
        },
        include: { currentDynamicLink: true },
      });
    });
    await this.audit.record({
      actor: user,
      action: 'QR_RETIRE',
      entityType: 'QRCode',
      entityId: id,
      before: { status: qr.status },
      after: { status: updated.status },
      metadata: { reason: dto.reason ?? null },
    });
    return this.decorate(updated);
  }

  async test(id: string) {
    const qr = await this.requireQr(id);
    const target = await this.loadTarget(
      qr.destinationType,
      this.targetIdFromQr(qr),
      true,
    );
    return {
      qr: this.decorate(qr),
      target,
      active: target.active && qr.status === QR_STATUS.ACTIVE,
      fallback: this.fallbackFromTarget(target),
    };
  }

  async history(id: string) {
    await this.requireQr(id);
    const [links, audit] = await Promise.all([
      this.prisma.dynamicLink.findMany({
        where: { qrCodeId: id },
        orderBy: { version: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: 'QRCode', entityId: id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    return { links, audit };
  }

  async stats(id: string, from?: string, to?: string) {
    await this.requireQr(id);
    const range = this.dateRange(from, to);
    const [byType, sessionRows, leads, conversions, conversionValue] =
      await Promise.all([
        this.prisma.trackingEvent.groupBy({
          by: ['eventType'],
          where: { qrCodeId: id, occurredAt: range },
          _count: { _all: true },
        }),
        this.prisma.trackingEvent.findMany({
          where: { qrCodeId: id, occurredAt: range, sessionId: { not: null } },
          distinct: ['sessionId'],
          select: { sessionId: true },
        }),
        this.prisma.lead.count({ where: { qrCodeId: id, createdAt: range } }),
        this.prisma.conversion.count({
          where: { qrCodeId: id, createdAt: range, status: 'confirmed' },
        }),
        this.prisma.conversion.aggregate({
          where: { qrCodeId: id, createdAt: range, status: 'confirmed' },
          _sum: { valueCents: true },
        }),
      ]);

    const count = (types: string[]) =>
      byType
        .filter((row) => types.includes(row.eventType))
        .reduce((sum, row) => sum + row._count._all, 0);

    return {
      qrCodeId: id,
      from: range.gte,
      to: range.lte ?? null,
      scans: count(['QR_SCAN']),
      impressions: count(['IMPRESSION']),
      views: count(['OFFER_VIEW']),
      clicks: count(['CLICK']),
      leads,
      redemptions: count(['REDEMPTION']),
      conversions,
      conversionValueCents: conversionValue._sum.valueCents ?? 0,
      uniqueSessions: sessionRows.filter((row) => row.sessionId).length,
      byType: byType.map((row) => ({
        eventType: row.eventType,
        count: row._count._all,
      })),
    };
  }

  // -------------------------------------------------------------------------
  // Business visibility
  // -------------------------------------------------------------------------

  async listForBusiness(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        highStreetId: true,
        campaignRequests: {
          select: { campaignId: true },
          where: { campaignId: { not: null } },
        },
      },
    });
    if (!business) throw new NotFoundException('Business not found');

    const memberships = await this.prisma.groupMembership.findMany({
      where: { businessId, status: 'active' },
      select: { groupId: true },
    });

    const campaigns = await this.prisma.campaign.findMany({
      where: { businessId },
      select: { id: true },
    });

    const qr = await this.prisma.qRCode.findMany({
      where: {
        OR: [
          { assignedBusinessId: businessId },
          ...(business.highStreetId
            ? [
                {
                  destinationType: QR_DESTINATION_TYPE.HIGH_STREET,
                  highStreetId: business.highStreetId,
                },
              ]
            : []),
          ...(memberships.length
            ? [
                {
                  destinationType: QR_DESTINATION_TYPE.GROUP,
                  groupId: { in: memberships.map((m) => m.groupId) },
                },
              ]
            : []),
          ...(campaigns.length
            ? [
                {
                  destinationType: QR_DESTINATION_TYPE.BUSINESS_CAMPAIGN,
                  campaignId: { in: campaigns.map((c) => c.id) },
                },
              ]
            : []),
        ],
      },
      include: { currentDynamicLink: true },
      orderBy: { createdAt: 'desc' },
    });

    return qr.map((item) => this.decorate(item));
  }

  async getForBusiness(user: AuthenticatedUser, id: string) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const qr = await this.prisma.qRCode.findUnique({
      where: { id },
      include: { currentDynamicLink: true },
    });
    if (!qr) throw new NotFoundException('QR code not found');
    await this.assertBusinessCanSee(user, businessId, qr);
    return this.decorate(qr);
  }

  async statsForBusiness(
    user: AuthenticatedUser,
    id: string,
    from?: string,
    to?: string,
  ) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const qr = await this.prisma.qRCode.findUnique({
      where: { id },
      select: { id: true, assignedBusinessId: true },
    });
    if (!qr) throw new NotFoundException('QR code not found');
    const visible = await this.prisma.qRCode.findUnique({
      where: { id },
      include: { currentDynamicLink: true },
    });
    if (!visible) throw new NotFoundException('QR code not found');
    await this.assertBusinessCanSee(user, businessId, visible);
    return this.stats(id, from, to);
  }

  // -------------------------------------------------------------------------
  // Public resolution and artwork
  // -------------------------------------------------------------------------

  async resolve(
    publicCode: string,
    sessionId?: string,
  ): Promise<QrResolveResult> {
    const qr = await this.prisma.qRCode.findUnique({
      where: { publicCode },
      include: { currentDynamicLink: true },
    });

    if (!qr) {
      return {
        qrCodeId: null,
        publicCode,
        label: null,
        destination: null,
        attribution: null,
        fallback: {
          type: 'invalid',
          message: 'This code is not recognised.',
        },
      };
    }

    const sid = sessionId || randomUUID();

    if (qr.status !== QR_STATUS.ACTIVE) {
      const reason =
        qr.status === QR_STATUS.PAUSED
          ? 'PAUSED'
          : qr.status === QR_STATUS.RETIRED
            ? 'RETIRED'
            : 'DRAFT';
      await this.recordScan(qr, sid, reason);
      return {
        qrCodeId: qr.id,
        publicCode,
        label: qr.label,
        destination: null,
        attribution: null,
        fallback: {
          type: qr.status === QR_STATUS.RETIRED ? 'retired' : 'paused',
          message:
            qr.status === QR_STATUS.RETIRED
              ? 'This code has been retired.'
              : qr.status === QR_STATUS.DRAFT
                ? 'This code is not active yet.'
                : 'This promotion is paused.',
        },
      };
    }

    const target = await this.loadTarget(
      qr.destinationType,
      this.targetIdFromQr(qr),
      true,
    );

    if (!target.active || !target.path) {
      await this.recordScan(qr, sid, target.reasonCode ?? 'TARGET_INACTIVE');
      return {
        qrCodeId: qr.id,
        publicCode,
        label: qr.label,
        destination: null,
        attribution: null,
        fallback: this.fallbackFromTarget(target),
      };
    }

    const link = qr.currentDynamicLink;
    if (!link) {
      await this.recordScan(qr, sid, 'TARGET_MISSING');
      return {
        qrCodeId: qr.id,
        publicCode,
        label: qr.label,
        destination: null,
        attribution: null,
        fallback: {
          type: 'unavailable',
          message: 'This promotion is no longer available.',
        },
      };
    }

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const token = signAttribution({
      qrCodeId: qr.id,
      dynamicLinkId: link.id,
      sessionId: sid,
      issuedAt: Date.now(),
      expiresAt: expiresAt.getTime(),
    });

    await this.recordScan(qr, sid, null, link.id);

    return {
      qrCodeId: qr.id,
      publicCode,
      label: qr.label,
      destination: {
        type: qr.destinationType,
        path: target.path,
      },
      attribution: {
        sessionId: sid,
        token,
        expiresAt: expiresAt.toISOString(),
      },
      fallback: null,
    };
  }

  async artwork(
    publicCode: string,
    format: 'svg' | 'png',
    size?: number,
  ): Promise<{ body: string | Buffer; contentType: string }> {
    const qr = await this.prisma.qRCode.findUnique({
      where: { publicCode },
      select: { publicCode: true },
    });
    if (!qr) throw new NotFoundException('QR code not found');

    const width = Math.min(2048, Math.max(128, Number(size) || 512));
    const url = this.publicUrl(qr.publicCode);

    if (format === 'png') {
      const buffer = await QRCodeLib.toBuffer(url, {
        type: 'png',
        width,
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      return { body: buffer, contentType: 'image/png' };
    }

    const svg = await QRCodeLib.toString(url, {
      type: 'svg',
      width,
      margin: 2,
      errorCorrectionLevel: 'M',
    });
    return { body: svg, contentType: 'image/svg+xml' };
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private async requireQr(id: string) {
    const qr = await this.prisma.qRCode.findUnique({
      where: { id },
      include: { currentDynamicLink: true },
    });
    if (!qr) throw new NotFoundException('QR code not found');
    return qr;
  }

  private targetColumns(type: string, targetId: string) {
    return {
      highStreetId: type === QR_DESTINATION_TYPE.HIGH_STREET ? targetId : null,
      groupId: type === QR_DESTINATION_TYPE.GROUP ? targetId : null,
      campaignId:
        type === QR_DESTINATION_TYPE.BUSINESS_CAMPAIGN ? targetId : null,
      brandId: type === QR_DESTINATION_TYPE.BRAND_CAMPAIGN ? targetId : null,
      promotionalItemId: type === QR_DESTINATION_TYPE.OFFER ? targetId : null,
    };
  }

  private targetIdFromQr(qr: {
    destinationType: string;
    highStreetId: string | null;
    groupId: string | null;
    campaignId: string | null;
    brandId: string | null;
    promotionalItemId: string | null;
  }): string {
    switch (qr.destinationType) {
      case QR_DESTINATION_TYPE.HIGH_STREET:
        return qr.highStreetId ?? '';
      case QR_DESTINATION_TYPE.GROUP:
        return qr.groupId ?? '';
      case QR_DESTINATION_TYPE.BUSINESS_CAMPAIGN:
        return qr.campaignId ?? '';
      case QR_DESTINATION_TYPE.BRAND_CAMPAIGN:
        return qr.brandId ?? '';
      case QR_DESTINATION_TYPE.OFFER:
        return qr.promotionalItemId ?? '';
      default:
        return '';
    }
  }

  private async loadTarget(
    type: string,
    targetId: string,
    requireActive: boolean,
  ): Promise<QrTargetResolution> {
    const now = new Date();
    const missing = (message: string): QrTargetResolution => ({
      destinationType: type,
      targetId,
      path: null,
      name: '',
      active: false,
      reasonCode: 'TARGET_MISSING',
      message,
    });
    const inactive = (
      name: string,
      path: string | null,
      message: string,
      reasonCode = 'TARGET_INACTIVE',
    ): QrTargetResolution => ({
      destinationType: type,
      targetId,
      path,
      name,
      active: false,
      reasonCode,
      message,
    });

    if (!targetId) return missing('Destination target is missing');

    if (type === QR_DESTINATION_TYPE.HIGH_STREET) {
      const highStreet = await this.prisma.highStreet.findUnique({
        where: { id: targetId },
        select: { id: true, slug: true, name: true, status: true, isActive: true },
      });
      if (!highStreet) return missing('High Street not found');
      const path = `/h/${highStreet.slug}`;
      const active = highStreet.status === 'active' && highStreet.isActive;
      if (!active) {
        return inactive(
          highStreet.name,
          path,
          'This High Street promotion is not currently active.',
        );
      }
      return {
        destinationType: type,
        targetId,
        path,
        name: highStreet.name,
        active: true,
        reasonCode: null,
        message: null,
      };
    }

    if (type === QR_DESTINATION_TYPE.GROUP) {
      const group = await this.prisma.group.findUnique({
        where: { id: targetId },
        select: { id: true, slug: true, name: true, status: true },
      });
      if (!group) return missing('Group not found');
      const path = `/g/${group.slug}`;
      if (group.status !== 'active') {
        return inactive(group.name, path, 'This group promotion is not currently active.');
      }
      const campaign = await this.prisma.campaign.findFirst({
        where: {
          groupId: group.id,
          campaignType: CAMPAIGN_TYPE.GROUP,
          status: 'active',
        },
        orderBy: { createdAt: 'desc' },
      });
      if (
        !campaign ||
        (campaign.startDate && campaign.startDate > now) ||
        (campaign.endDate && campaign.endDate < now)
      ) {
        return inactive(group.name, path, 'This group promotion is not currently active.');
      }
      return {
        destinationType: type,
        targetId,
        path,
        name: group.name,
        active: true,
        reasonCode: null,
        message: null,
      };
    }

    if (type === QR_DESTINATION_TYPE.BUSINESS_CAMPAIGN) {
      const campaign = await this.prisma.campaign.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          slug: true,
          name: true,
          campaignType: true,
          status: true,
          startDate: true,
          endDate: true,
        },
      });
      if (!campaign || campaign.campaignType !== CAMPAIGN_TYPE.BUSINESS) {
        return missing('Business campaign not found');
      }
      const path = `/c/${campaign.slug}`;
      const active =
        campaign.status === 'active' &&
        (!campaign.startDate || campaign.startDate <= now) &&
        (!campaign.endDate || campaign.endDate >= now);
      if (!active) {
        return inactive(
          campaign.name,
          path,
          'This business campaign is not currently active.',
        );
      }
      return {
        destinationType: type,
        targetId,
        path,
        name: campaign.name,
        active: true,
        reasonCode: null,
        message: null,
      };
    }

    if (type === QR_DESTINATION_TYPE.BRAND_CAMPAIGN) {
      const brand = await this.prisma.brand.findUnique({
        where: { id: targetId },
        select: { id: true, slug: true, name: true, status: true },
      });
      if (!brand) return missing('Brand not found');
      const path = `/b/${brand.slug}`;
      const campaign = await this.prisma.campaign.findFirst({
        where: {
          brandId: brand.id,
          campaignType: CAMPAIGN_TYPE.BRAND,
          status: 'active',
        },
        orderBy: { createdAt: 'desc' },
      });
      const active =
        brand.status === 'active' &&
        Boolean(campaign) &&
        (!campaign?.startDate || campaign.startDate <= now) &&
        (!campaign?.endDate || campaign.endDate >= now);
      if (!active) {
        return inactive(
          brand.name,
          path,
          'This brand promotion is not currently active.',
        );
      }
      return {
        destinationType: type,
        targetId,
        path,
        name: brand.name,
        active: true,
        reasonCode: null,
        message: null,
      };
    }

    if (type === QR_DESTINATION_TYPE.OFFER) {
      const item = await this.prisma.promotionalItem.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          title: true,
          status: true,
          startDate: true,
          endDate: true,
        },
      });
      if (!item) return missing('Offer not found');
      const path = `/offer/${item.id}`;
      const active =
        ['approved', 'scheduled', 'active'].includes(item.status) &&
        item.startDate <= now &&
        (!item.endDate || item.endDate >= now);
      if (!active) {
        return inactive(item.title, path, 'This offer is not currently active.');
      }
      return {
        destinationType: type,
        targetId,
        path,
        name: item.title,
        active: true,
        reasonCode: null,
        message: null,
      };
    }

    return missing('Unsupported destination type');
  }

  private async recordScan(
    qr: { id: string; publicCode: string },
    sessionId: string,
    reasonCode: string | null,
    dynamicLinkId?: string,
  ) {
    // QR-farming protection: the same session scanning the same code within a
    // short window is one scan. This keeps counters honest without blocking a
    // legitimate later revisit.
    const dedupeSeconds = Number(
      process.env.QR_SCAN_DEDUPE_SECONDS ?? 30,
    );
    if (sessionId && Number.isFinite(dedupeSeconds) && dedupeSeconds > 0) {
      const existing = await this.prisma.trackingEvent.findFirst({
        where: {
          eventType: 'QR_SCAN',
          qrCodeId: qr.id,
          sessionId,
          occurredAt: {
            gte: new Date(Date.now() - dedupeSeconds * 1000),
          },
        },
        select: { id: true },
      });
      if (existing) return;
    }

    await this.prisma.$transaction(async (tx) => {
      await this.tracking.record(
        {
          eventType: 'QR_SCAN',
          sessionId,
          qrCodeId: qr.id,
          dynamicLinkId: dynamicLinkId ?? null,
          metadata: reasonCode ? { reasonCode } : { source: 'QR' },
          consentState: 'unknown',
        },
        tx,
      );
      await tx.qRCode.update({
        where: { id: qr.id },
        data: {
          scanCount: { increment: 1 },
          lastScanAt: new Date(),
        },
      });
    });
  }

  private fallbackFromTarget(target: QrTargetResolution) {
    if (target.reasonCode === 'TARGET_MISSING') {
      return {
        type: 'unavailable',
        message: 'This promotion is no longer available.',
      };
    }
    return {
      type: 'inactive',
      message:
        target.message ?? 'This promotion is not currently active.',
    };
  }

  private dateRange(from?: string, to?: string) {
    const end = to ? new Date(to) : new Date();
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      end.setUTCHours(23, 59, 59, 999);
    }
    const start = from
      ? new Date(from)
      : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
      start.setUTCHours(0, 0, 0, 0);
    }
    return { gte: start, lte: end };
  }

  private publicBaseUrl(): string {
    return (
      process.env.QR_PUBLIC_BASE_URL ||
      process.env.WEB_PUBLIC_URL ||
      'http://localhost:6004'
    ).replace(/\/$/, '');
  }

  publicUrl(publicCode: string): string {
    return `${this.publicBaseUrl()}/q/${publicCode}`;
  }

  private decorate<T extends { publicCode: string }>(qr: T) {
    return {
      ...qr,
      publicUrl: this.publicUrl(qr.publicCode),
      artworkPath: `/public/q/${qr.publicCode}/artwork.svg`,
      artworkPngPath: `/public/q/${qr.publicCode}/artwork.png`,
    };
  }

  private async uniquePublicCode(): Promise<string> {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const bytes = randomBytes(PUBLIC_CODE_LENGTH);
      let code = '';
      for (let i = 0; i < PUBLIC_CODE_LENGTH; i += 1) {
        code += PUBLIC_CODE_ALPHABET[bytes[i] % PUBLIC_CODE_ALPHABET.length];
      }
      const existing = await this.prisma.qRCode.findUnique({
        where: { publicCode: code },
        select: { id: true },
      });
      if (!existing) return code;
    }
    throw new BadRequestException('Could not allocate a QR code');
  }

  private async assertBusinessCanSee(
    user: AuthenticatedUser,
    businessId: string,
    qr: {
      assignedBusinessId: string | null;
      destinationType: string;
      highStreetId: string | null;
      groupId: string | null;
      campaignId: string | null;
    },
  ) {
    if (qr.assignedBusinessId === businessId) return;

    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      select: { highStreetId: true },
    });

    if (
      qr.destinationType === QR_DESTINATION_TYPE.HIGH_STREET &&
      business?.highStreetId &&
      qr.highStreetId === business.highStreetId
    ) {
      return;
    }

    if (qr.destinationType === QR_DESTINATION_TYPE.GROUP && qr.groupId) {
      const membership = await this.prisma.groupMembership.findFirst({
        where: { groupId: qr.groupId, businessId, status: 'active' },
        select: { id: true },
      });
      if (membership) return;
    }

    if (
      qr.destinationType === QR_DESTINATION_TYPE.BUSINESS_CAMPAIGN &&
      qr.campaignId
    ) {
      const campaign = await this.prisma.campaign.findFirst({
        where: { id: qr.campaignId, businessId },
        select: { id: true },
      });
      if (campaign) return;
    }

    // Admin is handled by the controller guard; every other caller is a
    // business and must fail closed.
    throw new NotFoundException('QR code not found');
  }
}
