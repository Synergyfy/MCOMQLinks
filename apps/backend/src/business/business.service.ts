import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../common/audit.service';
import { BusinessScopeService } from '../common/business-scope.service';
import type { AuthenticatedUser } from '../common/access-control';
import { normalizeRole, USER_ROLES } from '../common/domain.constants';
import { McomCentralService, isAllowedLinksRole } from '../mcom/central/central.service';
import { UpdateBusinessProfileDto } from './dto/business.dto';

@Injectable()
export class BusinessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: BusinessScopeService,
    private readonly audit: AuditService,
    private readonly central: McomCentralService,
  ) {}

  async getMe(user: AuthenticatedUser) {
    const businessId = await this.scope.resolveBusinessId(user.id);
    const business = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
      include: { highStreet: true },
    });
    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async updateMe(
    user: AuthenticatedUser,
    dto: UpdateBusinessProfileDto,
  ) {
    const businessId =
      normalizeRole(user.role) === USER_ROLES.ADMIN
        ? undefined
        : await this.scope.resolveBusinessId(user.id);

    if (!businessId) {
      throw new BadRequestException(
        'Admin profile updates must use the admin endpoint',
      );
    }

    // MCOM Central is the source of truth for the business profile. Only
    // local branding colours can be changed from MCOM Links.
    const centralManagedFields = [
      'name',
      'description',
      'logoUrl',
      'contactEmail',
      'contactPhone',
      'address',
      'ownerName',
      'borough',
      'city',
      'postcode',
    ] as const;
    const attempted = centralManagedFields.filter(
      (field) => dto[field] !== undefined,
    );
    if (attempted.length > 0) {
      throw new ForbiddenException(
        'Business profile details are managed in MCOM Central. Open the profile editor from MCOM Central to update them.',
      );
    }

    const before = await this.prisma.businessProfile.findUnique({
      where: { id: businessId },
    });
    if (!before) throw new NotFoundException('Business not found');

    const data = {
      ...(dto.primaryColor !== undefined
        ? { primaryColor: dto.primaryColor }
        : {}),
      ...(dto.secondaryColor !== undefined
        ? { secondaryColor: dto.secondaryColor }
        : {}),
    };
    if (Object.keys(data).length === 0) return before;

    const updated = await this.prisma.businessProfile.update({
      where: { id: businessId },
      data,
    });

    await this.audit.record({
      actor: user,
      action: 'business.branding.updated',
      entityType: 'BusinessProfile',
      entityId: businessId,
      businessId,
      before,
      after: updated,
    });

    return updated;
  }

  async syncFromCentral(user: AuthenticatedUser) {
    try {
      const accessToken = await this.central.getValidCentralToken(user.id);
      const info = await this.central.fetchUserInfo(accessToken);
      if (!isAllowedLinksRole(info.role)) {
        throw new BadRequestException(
          'Central Hub returned a non-business role for this account',
        );
      }
      await this.central.syncBusinessProfile(user.id, info);
      return this.getMe(user);
    } catch (error) {
      await this.central
        .recordBusinessSyncFailure(user.id, error)
        .catch(() => undefined);
      throw error;
    }
  }
}
