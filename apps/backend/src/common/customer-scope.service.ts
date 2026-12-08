import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from './access-control';
import { CUSTOMER_STATUS, USER_ROLES } from './domain.constants';

/**
 * Object-level authorization for the optional customer surface.
 *
 * The customer ID is always derived from the authenticated JWT user. No
 * customer endpoint may accept a customer ID from the request body or query.
 */
@Injectable()
export class CustomerScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(user: AuthenticatedUser) {
    if (user?.role !== USER_ROLES.CUSTOMER) {
      throw new ForbiddenException(
        'This resource is available to customer accounts only',
      );
    }

    const profile = await this.prisma.customerProfile.findUnique({
      where: { userId: user.id },
    });

    if (!profile || profile.status === CUSTOMER_STATUS.DELETED) {
      throw new NotFoundException('No customer profile is linked to this account');
    }

    if (profile.status === CUSTOMER_STATUS.SUSPENDED) {
      throw new ForbiddenException('This customer account is suspended');
    }

    return profile;
  }

  async resolveCustomerId(user: AuthenticatedUser): Promise<string> {
    const profile = await this.getProfile(user);
    return profile.id;
  }
}
