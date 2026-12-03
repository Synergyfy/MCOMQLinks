import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  BusinessIdentity,
  offerBelongsToBusiness,
} from './business-scope';
import { USER_ROLES, type UserRole } from './domain.constants';

export interface AuthenticatedUser {
  id: string;
  role: string;
  name?: string | null;
}

export function isAdmin(user: AuthenticatedUser): boolean {
  return user?.role === USER_ROLES.ADMIN;
}

export function hasRole(
  user: AuthenticatedUser,
  ...roles: UserRole[]
): boolean {
  return roles.includes(user?.role as UserRole);
}

/**
 * Central authorization check for business-owned resources. Admins may access
 * anything; everyone else must be explicitly scoped to the business.
 */
export function assertBusinessAccess(
  user: AuthenticatedUser,
  business: BusinessIdentity,
): void {
  if (isAdmin(user)) return;

  if (user.role !== USER_ROLES.BUSINESS) {
    throw new ForbiddenException(
      'You do not have permission to access this business resource',
    );
  }
}

export function assertOfferBelongsToBusiness(
  offer: { businessId?: string | null; businessName?: string | null } | null,
  business: BusinessIdentity,
): void {
  if (!offer || !offerBelongsToBusiness(offer, business)) {
    throw new NotFoundException('Offer not found');
  }
}

export async function resolveBusinessIdentity(
  prisma: PrismaService,
  userId: string,
): Promise<BusinessIdentity> {
  const profile = await prisma.businessProfile.findUnique({
    where: { userId },
  });

  if (profile) {
    return { id: profile.id, name: profile.name };
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  return {
    // A business without a profile cannot own ID-scoped records yet; the
    // legacy name path keeps old data readable during the backfill.
    id: '',
    name: user?.name || 'My Business',
  };
}
