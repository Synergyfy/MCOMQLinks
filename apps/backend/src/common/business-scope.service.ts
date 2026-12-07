import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './access-control';
import { normalizeRole, USER_ROLES } from './domain.constants';

/**
 * Object-level authorization for the business-only MCOM Links platform.
 *
 * - ADMIN may access any business through the admin API.
 * - BUSINESS is always scoped to their own BusinessProfile.
 *
 * There are no local Agent or Account Manager identities. Those roles belong
 * to the 247GBS Affiliates platform and must never be granted business scope
 * here.
 */
@Injectable()
export class BusinessScopeService {
  constructor(private readonly prisma: PrismaService) {}

  isAdmin(user: AuthenticatedUser): boolean {
    return normalizeRole(user?.role) === USER_ROLES.ADMIN;
  }

  isBusiness(user: AuthenticatedUser): boolean {
    return normalizeRole(user?.role) === USER_ROLES.BUSINESS;
  }

  async resolveBusinessId(userId: string): Promise<string> {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      throw new NotFoundException(
        'No business profile is linked to this account',
      );
    }

    return profile.id;
  }

  async assertBusinessAccess(
    user: AuthenticatedUser,
    businessId: string | null | undefined,
  ): Promise<void> {
    if (this.isAdmin(user)) return;

    if (this.isBusiness(user) && businessId) {
      const owned = await this.prisma.businessProfile.findFirst({
        where: { id: businessId, userId: user.id },
        select: { id: true },
      });
      if (owned) return;
    }

    throw new ForbiddenException(
      'You do not have permission to access this business',
    );
  }
}
