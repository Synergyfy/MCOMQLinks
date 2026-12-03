import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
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
      offer: {
        create: jest.fn().mockResolvedValue({ id: 'offer-1' }),
        update: jest.fn().mockResolvedValue({}),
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
    const scope: any = {
      isAdmin: jest.fn().mockImplementation((u) => u.role === 'ADMIN'),
      assertAccountManager: jest.fn().mockResolvedValue(undefined),
    };
    return {
      service: new AdminCoreService(prisma, audit, notifications, scope),
      prisma,
      audit,
      notifications,
      scope,
    };
  }

  it('approves a submitted promotion, records the decision and projects it to Offer', async () => {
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
      legacyOfferId: null,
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
    expect(prisma.offer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: 'biz-1',
          businessName: 'Bella',
          status: 'approved',
        }),
      }),
    );
    expect(notifications.createMany).toHaveBeenCalled();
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

  it('rejects assigning a user whose role does not match', async () => {
    const { service, prisma } = createService();
    prisma.businessProfile.findUnique.mockResolvedValue({ id: 'biz-1', name: 'Bella' });
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      role: 'BUSINESS',
      name: 'Owner',
    });

    await expect(
      service.createAssignment(admin as any, {
        businessId: 'biz-1',
        userId: 'user-1',
        role: 'AGENT',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('blocks agents from reviewing submitted work', async () => {
    const { service, prisma } = createService();
    prisma.task.findUnique.mockResolvedValue({
      id: 'task-1',
      status: 'submitted',
      businessId: 'biz-1',
      title: 'Task',
    });

    await expect(
      service.reviewTask(
        { id: 'agent-1', role: 'AGENT', name: 'Agent' } as any,
        'task-1',
        { decision: 'approve' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
