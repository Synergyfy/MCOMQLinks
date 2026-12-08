import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './access-control';

export interface AuditEntry {
  actor?: AuthenticatedUser | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  businessId?: string | null;
  before?: unknown;
  after?: unknown;
  metadata?: unknown;
}

/**
 * Append-only audit trail for sensitive domain mutations. Audit failures must
 * never break the underlying operation, so they are logged and swallowed.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: entry.actor?.id ?? null,
          actorRole: entry.actor?.role ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          businessId: entry.businessId ?? null,
          before: entry.before === undefined ? null : JSON.stringify(entry.before),
          after: entry.after === undefined ? null : JSON.stringify(entry.after),
          metadata:
            entry.metadata === undefined
              ? null
              : JSON.stringify(entry.metadata),
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to write audit log for ${entry.action}: ${(error as Error).message}`,
      );
    }
  }
}
