import { BadRequestException } from '@nestjs/common';
import { AdminCoreService } from './admin-core.service';

describe('AdminCoreService (Phase 1 review and assignment rules)', () => {
  const admin = { id: 'admin-1', role: 'ADMIN', name: 'Admin' };

  function createService(overrides: Partial<any> = {}) {
    const prisma: any = {
      promotionalItem: {
        findUnique: jest.fn(),
        update: jest
          .fn()
          .mockImplementation(async ({ data }) => ({ id: 'promo-1', ...data })),
      },
      approval: {
        findFirst: jest.fn().mockResolvedValue({ id: 'approval-1' }),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({}),
      },
      businessProfile: {
        findUnique: jest.fn().mockResolvedValue({ userId: 'biz-user' }),
      },
      user: {
        findUnique: jest.fn(),
      },
      businessAssignment: {
        upsert: jest.fn().mockImplementation(async ({ create }) => ({ id: 'a-1', ...create })),
        updateMany: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      task: {
        findUnique: jest.fn(),
        update: jest.fn().mockImplementation(async ({ data }) => ({ id: 'task-1', ...data })),
      },
      taskSubmission: {
        updateMany: jest.fn().mockResolvedValue({}),
      },
      auditLog: { create: jest.fn() },
      ...overrides,
    };
    const audit: any = { record: jest.fn().mockResolvedValue(undefined) };
    const notifications: any = {
      create: jest.fn().mockResolvedValue(undefined),
      createMany: jest.fn().mockResolvedValue(undefined),
    };
    const rotatorCache: any = {
      invalidateAll: jest.fn(),
      invalidate: jest.fn(),
    };
    return {
      service: new AdminCoreService(
        prisma,
        audit,
        notifications,
        rotatorCache,
      ),
      prisma,
      audit,
      notifications,
      rotatorCache,
    };
  }

  it('approves a submitted promotion and records the decision', async () => {
    const { service, prisma, notifications } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      itemType: 'OFFER',
      title: 'Spring offer',
      shortDescription: '20% off',
      imageUrl: null,
      destinationUrl: 'https://example.com',
      ctaType: 'claim',
      startDate: new Date(),
      endDate: null,
      coupon: null,
      offerDetail: null,
      status: 'submitted',
      preparedByAgentId: null,
    });

    await service.decidePromotion(admin as any, 'promo-1', {
      status: 'approved',
      notes: 'Looks good',
    });

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'approved' }),
      }),
    );
    expect(prisma.approval.update).toHaveBeenCalled();
    expect(notifications.create).toHaveBeenCalled();
  });

  it('blocks an invalid promotion decision', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      status: 'draft',
      title: 'Draft offer',
      coupon: null,
      offerDetail: null,
    });

    await expect(
      service.decidePromotion(admin as any, 'promo-1', {
        status: 'approved',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });


  it('pauses an approved promotion', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      title: 'Spring offer',
      status: 'approved',
    });
    prisma.promotionalItem.update.mockResolvedValue({
      id: 'promo-1',
      status: 'paused',
    });

    await service.pausePromotion(admin as any, 'promo-1', 'Content review');

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'paused',
          pauseReason: 'Content review',
        }),
      }),
    );
  });

  it('resumes a paused promotion', async () => {
    const { service, prisma } = createService();
    prisma.promotionalItem.findUnique.mockResolvedValue({
      id: 'promo-1',
      businessId: 'biz-1',
      business: { name: 'Bella' },
      title: 'Spring offer',
      status: 'paused',
    });
    prisma.promotionalItem.update.mockResolvedValue({
      id: 'promo-1',
      status: 'active',
    });

    await service.resumePromotion(admin as any, 'promo-1');

    expect(prisma.promotionalItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'active' }),
      }),
    );
  });

});
