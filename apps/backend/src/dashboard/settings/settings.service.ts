import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  BusinessSettingsDto,
  UpdateBusinessSettingsDto,
} from './dto/business-settings.dto';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(userId: string): Promise<BusinessSettingsDto> {
    let profile = await this.prisma.businessProfile.findUnique({
      where: { userId },
    });

    if (!profile) {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      let currentPerms: Record<string, any> = {};
      try {
        currentPerms = JSON.parse(user?.mcomPermissions || '{}');
      } catch {}

      const hasLinksAccess = currentPerms.canAccess_links === true;
      const defaultPlan = await this.prisma.plan.findFirst({
        where: hasLinksAccess ? { isDefault: false } : { isDefault: true },
      });

      profile = await this.prisma.businessProfile.create({
        data: {
          userId,
          name: user?.name || 'My Business',
          description: 'Business description',
          logoUrl: null,
          contactEmail: user?.email || 'contact@example.com',
          contactPhone: null,
          address: null,
          primaryColor: '#2563eb',
          secondaryColor: '#f8fafc',
          plan: hasLinksAccess ? (defaultPlan?.name || 'Active') : 'None',
          subscriptionStatus: hasLinksAccess ? 'active' : 'pending',
          activePlanId: defaultPlan?.id || null,
        },
      });
    }

    return profile;
  }

  async updateSettings(
    userId: string,
    dto: UpdateBusinessSettingsDto,
  ): Promise<BusinessSettingsDto> {
    const profile = await this.prisma.businessProfile.findUnique({
      where: { userId },
    });

    // The canonical business profile (name, description, logo, contact
    // details, address) is owned by MCOM Central. It is mirrored into MCOM
    // Links by the profile.updated webhook and must never be edited here.
    // Only local branding colours remain editable on this surface.
    const safeDto = {
      ...(dto.primaryColor !== undefined
        ? { primaryColor: dto.primaryColor }
        : {}),
      ...(dto.secondaryColor !== undefined
        ? { secondaryColor: dto.secondaryColor }
        : {}),
    };

    if (!profile) {
      // Create the local shell, then keep the Central-managed fields at their
      // defaults until the next profile sync fills them in.
      return this.prisma.businessProfile.create({
        data: {
          userId,
          name: 'My Business',
          description: 'Business description',
          contactEmail: 'contact@example.com',
          ...safeDto,
        },
      });
    }

    if (Object.keys(safeDto).length === 0) {
      return profile;
    }

    return this.prisma.businessProfile.update({
      where: { id: profile.id },
      data: safeDto,
    });
  }
}
