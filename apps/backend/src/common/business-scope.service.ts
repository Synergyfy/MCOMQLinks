import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './access-control';
import {
  ASSIGNMENT_ROLES,
  normalizeRole,
  USER_ROLES,
} from './domain.constants';

/**
 * Central object-level authorization for Phase 1.
 *
 * Business scope is always derived server-side:
 *  - ADMIN sees everything.
 *  - BUSINESS is scoped to their own BusinessProfile.
 *  - ACCOUNT_MANAGER / AGENT are scoped to active BusinessAssignment rows.
 *
 * Never trust a client-supplied businessId for authorization.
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

  isWorkspaceUser(user: AuthenticatedUser): boolean {
    const role = normalizeRole(user?.role);
    return (
      role === USER_ROLES.AGENT || role === USER_ROLES.ACCOUNT_MANAGER
    );
  }

  /** Resolve the business owned by a BUSINESS user. */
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

  /**
   * Returns the business IDs visible to a workspace user, or null for an admin
   * (meaning "all businesses").
   */
  async getVisibleBusinessIds(
    user: AuthenticatedUser,
  ): Promise<string[] | null> {
    if (this.isAdmin(user)) return null;

    if (this.isBusiness(user)) {
      return [await this.resolveBusinessId(user.id)];
    }

    if (this.isWorkspaceUser(user)) {
      const assignments = await this.prisma.businessAssignment.findMany({
        where: { userId: user.id, active: true },
        select: { businessId: true },
      });
      return [...new Set(assignments.map((a) => a.businessId))];
    }

    return [];
  }

  /**
   * Assert the caller may read/write records for a business.
   * Admins pass; owners must own it; workspace users need an active assignment.
   */
  async assertBusinessAccess(
    user: AuthenticatedUser,
    businessId: string,
  ): Promise<void> {
    if (this.isAdmin(user)) return;

    if (this.isBusiness(user)) {
      const owned = await this.prisma.businessProfile.findFirst({
        where: { id: businessId, userId: user.id },
        select: { id: true },
      });
      if (owned) return;
      throw new ForbiddenException(
        'You do not have permission to access this business',
      );
    }

    if (this.isWorkspaceUser(user)) {
      const assignment = await this.prisma.businessAssignment.findFirst({
        where: { businessId, userId: user.id, active: true },
        select: { id: true },
      });
      if (assignment) return;
    }

    throw new ForbiddenException(
      'You do not have permission to access this business',
    );
  }

  /** Assert the caller is the primary or assigned Account Manager. */
  async assertAccountManager(
    user: AuthenticatedUser,
    businessId: string,
  ): Promise<void> {
    if (this.isAdmin(user)) return;
    if (normalizeRole(user.role) !== USER_ROLES.ACCOUNT_MANAGER) {
      throw new ForbiddenException(
        'Only an Account Manager may perform this action',
      );
    }
    const assignment = await this.prisma.businessAssignment.findFirst({
      where: {
        businessId,
        userId: user.id,
        role: ASSIGNMENT_ROLES.ACCOUNT_MANAGER,
        active: true,
      },
      select: { id: true },
    });
    if (!assignment) {
      throw new ForbiddenException(
        'You are not assigned as an Account Manager for this business',
      );
    }
  }

  /** True when the user has an active Account Manager assignment. */
  async isAssignedAccountManager(
    userId: string,
    businessId: string,
  ): Promise<boolean> {
    const assignment = await this.prisma.businessAssignment.findFirst({
      where: {
        businessId,
        userId,
        role: ASSIGNMENT_ROLES.ACCOUNT_MANAGER,
        active: true,
      },
      select: { id: true },
    });
    return Boolean(assignment);
  }
}
