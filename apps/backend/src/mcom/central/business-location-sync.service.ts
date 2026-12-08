import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { McomCentralService } from './central.service';

export interface BusinessLocationSyncSummary {
  processed: number;
  succeeded: number;
  failed: number;
  startedAt: string;
  finishedAt: string;
  errors: Array<{ businessId: string; name: string; message: string }>;
}

const DEFAULT_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DEFAULT_INITIAL_DELAY_MS = 60 * 1000; // 1 minute
const DEFAULT_STALE_MS = 24 * 60 * 60 * 1000; // 24 hours
const DEFAULT_BATCH_SIZE = 50;

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return !['false', '0', 'off', 'no'].includes(raw.toLowerCase());
}

/**
 * Pulls the canonical business profile/location (city, borough, postcode and
 * High Street assignment) from Central Hub on a schedule.
 *
 * Central Hub remains the source of truth. This process only mirrors the
 * fields returned by `syncBusinessProfile`; it never invents local values.
 *
 * Configuration:
 *   CENTRAL_LOCATION_SYNC_ENABLED=false        disable the scheduler
 *   CENTRAL_LOCATION_SYNC_INTERVAL_MS=21600000 every 6 hours
 *   CENTRAL_LOCATION_SYNC_INITIAL_DELAY_MS=60000
 *   CENTRAL_LOCATION_SYNC_STALE_MS=86400000    sync businesses older than 24h
 *   CENTRAL_LOCATION_SYNC_BATCH_SIZE=50
 */
@Injectable()
export class BusinessLocationSyncService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(BusinessLocationSyncService.name);
  private initialTimer?: NodeJS.Timeout;
  private intervalTimer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly central: McomCentralService,
  ) {}

  onApplicationBootstrap() {
    if (!this.enabled) {
      this.logger.log('Central Hub location sync is disabled.');
      return;
    }

    this.logger.log(
      `Central Hub location sync enabled: every ${Math.round(
        this.intervalMs / 1000,
      )}s, batch ${this.batchSize}, stale after ${Math.round(
        this.staleMs / 1000,
      )}s.`,
    );

    // Do not slow down boot; let HTTP traffic settle first.
    this.initialTimer = setTimeout(() => {
      void this.runScheduled();
      this.intervalTimer = setInterval(
        () => void this.runScheduled(),
        this.intervalMs,
      );
    }, this.initialDelayMs);
  }

  onApplicationShutdown() {
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.intervalTimer) clearInterval(this.intervalTimer);
  }

  /**
   * Syncs businesses that are due. `force` ignores the staleness window and is
   * used by the admin "sync all now" trigger.
   */
  async syncStaleBusinesses(options: {
    force?: boolean;
    limit?: number;
  } = {}): Promise<BusinessLocationSyncSummary> {
    const startedAt = new Date();
    const limit = Math.min(
      Math.max(Number(options.limit) || this.batchSize, 1),
      250,
    );
    const staleBefore = new Date(Date.now() - this.staleMs);

    const businesses = await this.findBusinessesToSync(
      options.force ? undefined : staleBefore,
      limit,
    );

    const summary: BusinessLocationSyncSummary = {
      processed: 0,
      succeeded: 0,
      failed: 0,
      startedAt: startedAt.toISOString(),
      finishedAt: startedAt.toISOString(),
      errors: [],
    };

    for (const business of businesses) {
      summary.processed += 1;
      try {
        await this.prisma.businessProfile.update({
          where: { id: business.id },
          data: {
            centralSyncAttemptedAt: new Date(),
            centralSyncError: null,
          },
        });

        const token = await this.central.getValidCentralToken(business.userId);
        const userInfo = await this.central.fetchUserInfo(token);
        await this.central.syncBusinessProfile(business.userId, userInfo);
        summary.succeeded += 1;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        summary.failed += 1;
        summary.errors.push({
          businessId: business.id,
          name: business.name,
          message,
        });
        this.logger.warn(
          `Central Hub location sync failed for ${business.name} (${business.id}): ${message}`,
        );
        await this.central
          .recordBusinessSyncFailure(business.userId, error)
          .catch(() => undefined);
      }
    }

    summary.finishedAt = new Date().toISOString();
    return summary;
  }

  private async findBusinessesToSync(staleBefore: Date | undefined, limit: number) {
    const baseWhere = {
      status: { not: 'archived' as const },
      user: { mcomUserId: { not: null } },
    };

    if (!staleBefore) {
      return this.prisma.businessProfile.findMany({
        where: baseWhere,
        select: {
          id: true,
          name: true,
          userId: true,
          centralSyncAttemptedAt: true,
        },
        orderBy: { centralSyncAttemptedAt: 'asc' },
        take: limit,
      });
    }

    const neverSynced = await this.prisma.businessProfile.findMany({
      where: { ...baseWhere, centralSyncAttemptedAt: null },
      select: {
        id: true,
        name: true,
        userId: true,
        centralSyncAttemptedAt: true,
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });

    const remaining = limit - neverSynced.length;
    const stale =
      remaining > 0
        ? await this.prisma.businessProfile.findMany({
            where: {
              ...baseWhere,
              centralSyncAttemptedAt: { lt: staleBefore },
            },
            select: {
              id: true,
              name: true,
              userId: true,
              centralSyncAttemptedAt: true,
            },
            orderBy: { centralSyncAttemptedAt: 'asc' },
            take: remaining,
          })
        : [];

    return [...neverSynced, ...stale];
  }

  private async runScheduled() {
    if (this.running) {
      this.logger.warn(
        'Skipping Central Hub location sync run because the previous run is still active.',
      );
      return;
    }
    this.running = true;
    try {
      const summary = await this.syncStaleBusinesses();
      if (summary.processed === 0) {
        this.logger.debug('Central Hub location sync: no businesses due.');
        return;
      }
      this.logger.log(
        `Central Hub location sync: ${summary.succeeded}/${summary.processed} succeeded, ${summary.failed} failed.`,
      );
    } catch (error) {
      this.logger.error(
        `Central Hub location sync run failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.running = false;
    }
  }

  private get enabled() {
    return envBool('CENTRAL_LOCATION_SYNC_ENABLED', true);
  }

  private get intervalMs() {
    return Math.max(
      60_000,
      envNumber('CENTRAL_LOCATION_SYNC_INTERVAL_MS', DEFAULT_INTERVAL_MS),
    );
  }

  private get initialDelayMs() {
    return Math.max(
      0,
      envNumber(
        'CENTRAL_LOCATION_SYNC_INITIAL_DELAY_MS',
        DEFAULT_INITIAL_DELAY_MS,
      ),
    );
  }

  private get staleMs() {
    return Math.max(
      60_000,
      envNumber('CENTRAL_LOCATION_SYNC_STALE_MS', DEFAULT_STALE_MS),
    );
  }

  private get batchSize() {
    return Math.max(
      1,
      Math.floor(
        envNumber('CENTRAL_LOCATION_SYNC_BATCH_SIZE', DEFAULT_BATCH_SIZE),
      ),
    );
  }
}
