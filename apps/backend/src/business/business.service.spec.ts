import { BadRequestException } from '@nestjs/common';
import { BusinessService } from './business.service';

describe('BusinessService (Phase 1 ownership and workflow)', () => {
  const businessUser = {
    id: 'user-1',
    role: 'BUSINESS',
    name: 'Bella',
  };

  function createService(overrides: Partial<any> = {}) {
    const prisma: any = {
      businessProfile: {
        findUnique: jest.fn().mockResolvedValue({ id: 'biz-1' }),
      },
      promotionalItem: {
        create: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'promo-1', ...data })),
        findUnique: jest.fn(),
        findFirst: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        update: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'promo-1', ...data })),
      },
      approval: {
        create: jest.fn().mockResolvedValue({}),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }]),
      },
      campaignRequest: {
        findUnique: jest.fn(),
        update: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'cr-1', ...data })),
      },
      businessProduct: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      businessService: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      ...overrides,
    };

    const scope: any = {
      isBusiness: jest.fn().mockImplementation((u) => u.role === 'BUSINESS'),
      resolveBusinessId: jest.fn().mockResolvedValue('biz-1'),
      assertBusinessAccess: jest.fn().mockResolvedValue(undefined),
    };
    const audit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const notifications: any = {
      create: jest.fn().mockResolvedValue(undefined),
      createMany: jest.fn().mockResolvedValue(undefined),
    };
    const central: any = {
      getValidCentralToken: jest.fn().mockResolvedValue('central-token'),
      fetchUserInfo: jest.fn().mockResolvedValue({
        sub: 'central-1',
        email: 'bella@example.com',
        role: 'BUSINESS',
        name: 'Bella',
        permissions: {},
        packages: [],
      }),
      syncBusinessProfile: jest.fn().mockResolvedValue(undefined),
    };

    return {
      service: new BusinessService(prisma, scope, audit, notifications, central),
      prisma,
      scope,
      audit,
      notifications,
      central,
    };
  }

  it('creates a promotion as a draft owned by the resolved business', async () => {
    const { service, prisma, audit } = createService();

    await service.createPromotion(businessUser as any, {
      itemType: 'COUPON',
      title: '£10 off',
      coupon: { code: 'TENOFF' },
    } as any);

    expect(prisma.promotionalItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: 'biz-1',
          status: 'draft',
          createdById: 'user-1',
          coupon: { create: expect.objectContaining({ code: 'TENOFF' }) },
        }),
      }),
    );
    expect(audit.record).toHaveBeenCalled();
  });

  it('ignores a client-supplied businessId and always uses the session business', async () => {
    const { service, prisma } = createService();

    await service.createPromotion(businessUser as any, {
      businessId: 'biz-2',
      itemType: 'OFFER',
      title: 'Scoped correctly',
    } as any);

    expect(prisma.promotionalItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ businessId: 'biz-1' }),
      }),
    );
  });

  it('submits a draft and records an approval request', async () => {
    const { service, prisma, notifications } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      title: 'Spring offer',
      status: 'draft',
      businessId: 'biz-1',
      version: 0,
      offerDetail: null,
      coupon: null,
      business: { name: 'Bella' },
    });
    prisma.promotionalItem.update.mockResolvedValue({
      id: 'promo-1',
      status: 'submitted',
    });

    await service.submitPromotion(businessUser as any, 'promo-1');

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'submitted' }) }),
    );
    expect(prisma.approval.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          entityType: 'PROMOTIONAL_ITEM',
          entityId: 'promo-1',
          status: 'pending',
        }),
      }),
    );
    expect(notifications.createMany).toHaveBeenCalled();
  });

  it('blocks resubmitting content that is already approved', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      status: 'approved',
      businessId: 'biz-1',
      business: { name: 'Bella' },
    });

    await expect(
      service.submitPromotion(businessUser as any, 'promo-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('submits a campaign request and notifies admins', async () => {
    const { service, prisma, notifications } = createService();
    prisma.campaignRequest.findUnique.mockResolvedValue({
      id: 'cr-1',
      status: 'draft',
      businessId: 'biz-1',
      title: 'Spring weekend',
    });
    prisma.campaignRequest.update.mockResolvedValue({
      id: 'cr-1',
      status: 'submitted',
    });

    await service.submitCampaignRequest(businessUser as any, 'cr-1');

    expect(prisma.campaignRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'submitted' }) }),
    );
    expect(notifications.createMany).toHaveBeenCalled();
  });
  it('creates a draft revision when editing live content and leaves the live row untouched', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      status: 'approved',
      businessId: 'biz-1',
      version: 2,
      title: 'Live title',
      shortDescription: 'Live description',
      imageUrl: null,
      mediaType: 'image',
      destinationType: 'EXTERNAL',
      destinationUrl: null,
      ctaLabel: 'Find out more',
      ctaType: 'redirect',
      itemType: 'OFFER',
      startDate: new Date(),
      endDate: null,
      participationInterest: false,
      offerDetail: null,
      coupon: null,
    });

    await service.updatePromotion(businessUser as any, 'promo-1', {
      title: 'Updated live offer',
    });

    expect(prisma.promotionalItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          revisionOfId: 'promo-1',
          status: 'draft',
          title: 'Updated live offer',
        }),
      }),
    );
    expect(prisma.promotionalItem.update).not.toHaveBeenCalled();
  });

  it('nominates an approved promotion for rotation', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      status: 'approved',
      businessId: 'biz-1',
      participationInterest: false,
    });
    prisma.promotionalItem.update.mockResolvedValue({
      id: 'promo-1',
      participationInterest: true,
    });

    await service.setParticipationInterest(
      businessUser as any,
      'promo-1',
      true,
    );

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ participationInterest: true }),
      }),
    );
  });

  it('syncs the business profile from Central Hub', async () => {
    const { service, central } = createService();

    await service.syncFromCentral(businessUser as any);

    expect(central.syncBusinessProfile).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ role: 'BUSINESS' }),
    );
  });


  it('blocks reading a promotion owned by another business', async () => {
    const { service, prisma, scope } = createService();
    const { ForbiddenException } = require('@nestjs/common');
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-2',
      offerDetail: null,
      coupon: null,
    });
    scope.assertBusinessAccess.mockRejectedValueOnce(
      new ForbiddenException('nope'),
    );

    await expect(
      service.getPromotion(businessUser as any, 'promo-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks updating a product owned by another business', async () => {
    const { service, prisma, scope } = createService();
    const { ForbiddenException } = require('@nestjs/common');
    prisma.businessProduct.findUnique.mockResolvedValue({
      id: 'prod-1',
      businessId: 'biz-2',
      name: 'Other product',
    });
    scope.assertBusinessAccess.mockRejectedValueOnce(
      new ForbiddenException('nope'),
    );

    await expect(
      service.updateProduct(businessUser as any, 'prod-1', { name: 'Hijack' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

});
