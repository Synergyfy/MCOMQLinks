import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { McomCentralService, McomUserInfo } from '../central/central.service';

type CentralWebhookPayload = {
  event?: string;
  platform?: string;
  timestamp?: string;
  data?: Record<string, any>;
};

@Injectable()
export class WebhookService {
  private readonly logger = new Logger(WebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly central: McomCentralService,
  ) {}

  // Handles lifecycle events from MCOM Central and reconciles local entitlements.
  async handleEvent(payload: CentralWebhookPayload): Promise<void> {
    const event = payload?.event;
    const data = payload?.data || {};

    if (event === 'package.created' || event === 'package.renewed') {
      await this.activatePackage(data);
    } else if (event === 'package.cancelled') {
      await this.cancelPackage(data);
    } else if (event === 'package.expired') {
      await this.expirePackage(data);
    }
  }

  /**
   * Central Hub profile synchronization.
   *
   * `profile.updated` carries only the CHS user id. We pull the canonical
   * profile over the B2B service mesh and mirror it locally. `profile.deleted`
   * marks the local business/customer unavailable until a later restore.
   */
  async handleProfileEvent(payload: CentralWebhookPayload): Promise<void> {
    const event = payload?.event;
    const data = payload?.data || {};

    if (event !== 'profile.updated' && event !== 'profile.deleted') {
      this.logger.debug(`Ignoring unsupported profile event "${event}"`);
      return;
    }

    const chsUserId = String(data.userId || '').trim();
    if (!chsUserId) {
      this.logger.warn(`Received ${event} without data.userId`);
      return;
    }

    const eventId = String(data.eventId || '').trim();
    if (eventId && !(await this.beginEvent(eventId, event))) {
      return;
    }

    try {
      const localUser = await this.prisma.user.findUnique({
        where: { mcomUserId: chsUserId },
        select: { id: true, email: true, name: true, role: true },
      });

      // The business may not have signed in to MCOM Links yet. SSO will sync
      // the canonical profile when they do, so there is nothing to update.
      if (!localUser) {
        this.logger.log(
          `Skipping ${event} for ${chsUserId}: no linked MCOM Links user`,
        );
        if (eventId) await this.completeEvent(eventId);
        return;
      }

      if (event === 'profile.deleted') {
        await this.markProfileDeleted(localUser.id);
        if (eventId) await this.completeEvent(eventId);
        return;
      }

      let profile: McomUserInfo;
      try {
        profile = await this.central.fetchEcosystemProfile(chsUserId);
      } catch (error) {
        if (this.isNotFound(error)) {
          // Central returns 404 for deleted/no-longer-visible users.
          await this.markProfileDeleted(localUser.id);
          if (eventId) await this.completeEvent(eventId);
          return;
        }
        throw error;
      }

      await this.applyProfile(localUser.id, profile);
      if (eventId) await this.completeEvent(eventId);
    } catch (error) {
      if (eventId) await this.failEvent(eventId, error);
      throw error;
    }
  }

  /**
   * Central Hub membership synchronization.
   *
   * The event carries the app-scoped package grant (`externalPlanId`,
   * `packageName`, limits, expiry) and the canonical membership status. We map
   * it onto the local plan catalogue and the business entitlement used by the
   * subscription guards.
   */
  async handleMembershipEvent(payload: CentralWebhookPayload): Promise<void> {
    const event = payload?.event;
    const data = payload?.data || {};

    if (event !== 'membership.updated') {
      this.logger.debug(`Ignoring unsupported membership event "${event}"`);
      return;
    }

    const chsUserId = String(data.userId || data.mcomUserId || '').trim();
    if (!chsUserId) {
      this.logger.warn('Received membership.updated without data.userId');
      return;
    }

    const eventId = String(data.eventId || '').trim();
    if (eventId && !(await this.beginEvent(eventId, event))) {
      return;
    }

    try {
      const localUser = await this.prisma.user.findUnique({
        where: { mcomUserId: chsUserId },
        select: { id: true, email: true, name: true },
      });

      if (!localUser) {
        this.logger.log(
          `Skipping ${event} for ${chsUserId}: no linked MCOM Links user`,
        );
        if (eventId) await this.completeEvent(eventId);
        return;
      }

      const membership = (data.membership || {}) as Record<string, any>;
      const pkg = (data.package || {}) as Record<string, any>;
      const status = String(
        pkg.status || membership.status || 'active',
      ).toLowerCase();
      const externalPlanId = pkg.externalPlanId ?? membership.planId ?? null;
      const packageName =
        pkg.packageName || membership.planName || 'Membership';
      const planName = membership.planName || packageName;
      const expiresAt = pkg.expiresAt ?? membership.expiresAt ?? null;

      if (status === 'active') {
        await this.activateMembership(localUser, {
          externalPlanId,
          packageName,
          planName,
          expiresAt,
        });
      } else {
        await this.deactivateMembership(localUser, status);
      }

      if (eventId) await this.completeEvent(eventId);
    } catch (error) {
      if (eventId) await this.failEvent(eventId, error);
      throw error;
    }
  }

  // ─── Profile application ────────────────────────────────────────────────

  private async applyProfile(
    userId: string,
    profile: McomUserInfo,
  ): Promise<void> {
    const chsRole = String(profile.role || '').toUpperCase();

    if (chsRole === 'BUSINESS') {
      await this.central.syncBusinessProfile(userId, profile);
      if (profile.name) {
        await this.prisma.user.update({
          where: { id: userId },
          data: { name: profile.name },
        });
      }
      return;
    }

    if (chsRole === 'CUSTOMER') {
      await this.central.syncCustomerProfile(userId, profile);
      if (profile.name) {
        await this.prisma.user.update({
          where: { id: userId },
          data: { name: profile.name },
        });
      }
      return;
    }

    this.logger.debug(
      `Ignoring profile for MCOM Links user ${userId}: CHS role ${chsRole || 'unknown'} is not supported`,
    );
  }

  private async markProfileDeleted(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { mcomPermissions: true },
    });
    const permissions = this.parsePermissions(user?.mcomPermissions);
    delete permissions.canAccess_links;

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          mcomPermissions: JSON.stringify(permissions),
          autoRenew: false,
        },
      }),
      this.prisma.businessProfile.updateMany({
        where: { userId },
        data: {
          status: 'suspended',
          subscriptionStatus: 'suspended',
        },
      }),
      this.prisma.customerProfile.updateMany({
        where: { userId },
        data: { status: 'deleted' },
      }),
    ]);
  }

  // ─── Membership application ─────────────────────────────────────────────

  private async activateMembership(
    user: { id: string; email: string; name: string | null },
    input: {
      externalPlanId?: string | null;
      packageName: string;
      planName: string;
      expiresAt?: string | null;
    },
  ): Promise<void> {
    const localPlan = await this.findLocalPlan(
      input.externalPlanId,
      input.packageName,
      input.planName,
    );
    const planName = localPlan?.name || input.packageName || input.planName;

    await this.prisma.businessProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        name: user.name || 'My Business',
        description: 'Business Profile',
        contactEmail: user.email,
        activePlanId: localPlan?.id ?? null,
        plan: planName,
        planExpiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
        subscriptionStatus: 'active',
      },
      update: {
        activePlanId: localPlan?.id ?? undefined,
        plan: planName,
        planExpiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
        subscriptionStatus: 'active',
      },
    });

    // Mirror the Central package grant into the local membership so every
    // entitlement lookup (not just the profile fallback) sees an active plan.
    const variant =
      await this.findLocalPlanVariant(input.externalPlanId, localPlan?.id);
    if (variant) {
      const expiresAt = input.expiresAt
        ? new Date(input.expiresAt)
        : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
      await this.prisma.membership.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          planVariantId: variant.id,
          isActive: true,
          startDate: new Date(),
          expiresAt,
          endDate: expiresAt,
        },
        update: {
          planVariantId: variant.id,
          isActive: true,
          startDate: new Date(),
          expiresAt,
          endDate: expiresAt,
        },
      });
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { mcomPermissions: true },
    });
    const permissions = this.parsePermissions(existing?.mcomPermissions);
    permissions.canAccess_links = true;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        autoRenew: true,
        mcomPermissions: JSON.stringify(permissions),
      },
    });
  }

  private async findLocalPlanVariant(
    externalPlanId?: string | null,
    localPlanId?: string | null,
  ) {
    if (externalPlanId) {
      const byId = await this.prisma.planVariant
        .findUnique({
          where: { id: externalPlanId },
          select: { id: true },
        })
        .catch(() => null);
      if (byId) return byId;
    }

    const planId = localPlanId || externalPlanId;
    if (!planId) return null;

    const variants = await this.prisma.planVariant.findMany({
      where: { planId, isActive: true },
      include: { tierLevel: true },
      orderBy: { tierLevel: { sortOrder: 'asc' } },
    });
    if (!variants.length) {
      // `externalPlanId` may be a plan slug rather than an id.
      const plan = await this.prisma.plan
        .findUnique({ where: { slug: planId } })
        .catch(() => null);
      if (!plan) return null;
      const planVariants = await this.prisma.planVariant.findMany({
        where: { planId: plan.id, isActive: true },
        include: { tierLevel: true },
        orderBy: { tierLevel: { sortOrder: 'asc' } },
      });
      return (
        planVariants.find((v) => v.tierLevel?.name === 'STANDARD') ||
        planVariants[0] ||
        null
      );
    }
    return (
      variants.find((v) => v.tierLevel?.name === 'STANDARD') || variants[0]
    );
  }

  private async deactivateMembership(
    user: { id: string },
    status: string,
  ): Promise<void> {
    const defaultPlan = await this.prisma.plan.findFirst({
      where: { isDefault: true },
    });

    await this.prisma.membership.updateMany({
      where: { userId: user.id },
      data: { isActive: false },
    });

    await this.prisma.businessProfile.updateMany({
      where: { userId: user.id },
      data: {
        activePlanId: defaultPlan?.id ?? null,
        plan: defaultPlan?.name || 'None',
        planExpiresAt: null,
        subscriptionStatus: status,
      },
    });

    const existing = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { mcomPermissions: true },
    });
    const permissions = this.parsePermissions(existing?.mcomPermissions);
    delete permissions.canAccess_links;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        autoRenew: false,
        mcomPermissions: JSON.stringify(permissions),
      },
    });
  }

  private async findLocalPlan(
    externalPlanId?: string | null,
    packageName?: string | null,
    planName?: string | null,
  ) {
    if (externalPlanId) {
      const byId = await this.prisma.plan
        .findUnique({ where: { id: externalPlanId } })
        .catch(() => null);
      if (byId) return byId;

      const bySlug = await this.prisma.plan
        .findUnique({ where: { slug: externalPlanId } })
        .catch(() => null);
      if (bySlug) return bySlug;

      const byName = await this.prisma.plan.findFirst({
        where: { name: { equals: externalPlanId, mode: 'insensitive' } },
      });
      if (byName) return byName;
    }

    for (const name of [packageName, planName]) {
      if (!name) continue;
      const plan = await this.prisma.plan.findFirst({
        where: { name: { equals: name, mode: 'insensitive' } },
      });
      if (plan) return plan;
    }

    return null;
  }

  // ─── Deduplication ledger ───────────────────────────────────────────────

  private async beginEvent(eventId: string, event: string): Promise<boolean> {
    const existing = await this.prisma.mcomWebhookEvent.findUnique({
      where: { eventId },
    });
    if (existing?.status === 'processed') {
      this.logger.debug(`Skipping duplicate ${event} (${eventId})`);
      return false;
    }

    await this.prisma.mcomWebhookEvent.upsert({
      where: { eventId },
      create: {
        eventId,
        event,
        status: 'processing',
        attempts: 1,
      },
      update: {
        event,
        status: 'processing',
        attempts: { increment: 1 },
        error: null,
      },
    });

    return true;
  }

  private async completeEvent(eventId: string): Promise<void> {
    await this.prisma.mcomWebhookEvent.update({
      where: { eventId },
      data: { status: 'processed', processedAt: new Date(), error: null },
    });
  }

  private async failEvent(eventId: string, error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    await this.prisma.mcomWebhookEvent
      .update({
        where: { eventId },
        data: { status: 'failed', error: message.slice(0, 2000) },
      })
      .catch(() => undefined);
  }

  private parsePermissions(raw?: string | null): Record<string, any> {
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private isNotFound(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      (error as { response?: { status?: number } }).response?.status === 404
    );
  }

  // ─── Legacy package lifecycle handlers ──────────────────────────────────

  private async activatePackage(data: any) {
    if (!data.mcomUserId) return;
    const user = await this.prisma.user.findUnique({
      where: { mcomUserId: data.mcomUserId },
    });
    if (!user) return;

    const localPlan = await this.prisma.plan
      .findUnique({ where: { id: data.externalPlanId } })
      .catch(() => null);

    const planName =
      localPlan?.name || data.packageName || data.planName || 'Active';
    await this.prisma.businessProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        name: user.name || 'My Business',
        description: 'Business Profile',
        contactEmail: user.email,
        activePlanId: localPlan?.id || data.externalPlanId || null,
        plan: planName,
        planExpiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
        subscriptionStatus: 'active',
      },
      update: {
        activePlanId: localPlan?.id || data.externalPlanId || null,
        plan: planName,
        planExpiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
        subscriptionStatus: 'active',
      },
    });

    const currentPerms = this.parsePermissions(user.mcomPermissions);
    currentPerms.canAccess_links = true;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        autoRenew: true,
        mcomPermissions: JSON.stringify(currentPerms),
      },
    });
  }

  private async cancelPackage(data: any) {
    if (!data.mcomUserId) return;
    const user = await this.prisma.user.findUnique({
      where: { mcomUserId: data.mcomUserId },
    });
    if (user) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { autoRenew: false },
      });
    }
  }

  private async expirePackage(data: any) {
    if (!data.mcomUserId) return;
    const user = await this.prisma.user.findUnique({
      where: { mcomUserId: data.mcomUserId },
    });
    if (!user) return;

    // Downgrade to the default (free) plan -> "No Payment = No Visibility".
    const defaultPlan = await this.prisma.plan.findFirst({
      where: { isDefault: true },
    });
    await this.prisma.businessProfile.update({
      where: { userId: user.id },
      data: {
        activePlanId: defaultPlan?.id || null,
        plan: defaultPlan?.name || 'None',
        subscriptionStatus: 'expired',
      },
    });
  }
}
