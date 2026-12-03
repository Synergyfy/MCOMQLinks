import { BadRequestException } from '@nestjs/common';
import { TrackingService } from './tracking.service';

function makePrisma() {
  const prisma: any = {
    trackingEvent: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async ({ data }) => ({
        id: 'event-1',
        ...data,
      })),
      groupBy: jest.fn(),
      findMany: jest.fn(),
    },
    activity: {
      create: jest.fn().mockImplementation(async ({ data }) => ({
        id: 'activity-1',
        ...data,
      })),
    },
    rotatorItem: { findUnique: jest.fn().mockResolvedValue(null) },
    offer: { findUnique: jest.fn().mockResolvedValue(null) },
    promotionalItem: { findUnique: jest.fn().mockResolvedValue(null) },
    lead: {
      create: jest.fn().mockImplementation(async ({ data }) => ({
        id: 'lead-1',
        ...data,
      })),
    },
  };
  prisma.$transaction = jest.fn(async (callback: any) => callback(prisma));
  return prisma;
}

describe('TrackingService', () => {
  it('maps legacy event names into canonical event types', () => {
    const service = new TrackingService(makePrisma());
    expect(service.normalizeType('QUICK_CLAIM')).toBe('LEAD');
    expect(service.normalizeType('REDIRECT')).toBe('CLICK');
    expect(service.normalizeType('VIEW')).toBe('OFFER_VIEW');
    expect(service.normalizeType('QR_SCAN')).toBe('QR_SCAN');
    expect(() => service.normalizeType('NOT_A_REAL_EVENT')).toThrow(
      BadRequestException,
    );
  });

  it('never writes PII into the tracking or Activity metadata', async () => {
    const prisma = makePrisma();
    const service = new TrackingService(prisma);

    await service.record({
      eventType: 'LEAD',
      activityType: 'QUICK_CLAIM',
      businessId: 'biz-1',
      sessionId: 'session-1',
      consentState: 'granted',
      metadata: {
        email: 'customer@example.com',
        phone: '07000000000',
        action: 'claim',
      },
    });

    const trackingData = prisma.trackingEvent.create.mock.calls[0][0].data;
    const activityData = prisma.activity.create.mock.calls[0][0].data;
    expect(trackingData.metadata).toBe('{"action":"claim"}');
    expect(activityData.metadata).toBe('{"action":"claim"}');
    expect(JSON.stringify(trackingData)).not.toContain('customer@example.com');
    expect(JSON.stringify(activityData)).not.toContain('07000000000');
  });

  it('returns the existing event for a duplicate eventKey', async () => {
    const prisma = makePrisma();
    prisma.trackingEvent.findUnique.mockResolvedValue({ id: 'existing' });
    const service = new TrackingService(prisma);

    const result = await service.record({
      eventType: 'CLICK',
      eventKey: 'same-key',
      businessId: 'biz-1',
    });

    expect(result.trackingEventId).toBe('existing');
    expect(prisma.trackingEvent.create).not.toHaveBeenCalled();
  });

  it('rejects a lead without explicit consent', async () => {
    const service = new TrackingService(makePrisma());
    await expect(
      service.createLead({
        email: 'customer@example.com',
        consentState: 'denied',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a consenting lead and a LEAD event', async () => {
    const prisma = makePrisma();
    const service = new TrackingService(prisma);

    const result = await service.createLead({
      name: 'Customer',
      email: 'customer@example.com',
      phone: '07000000000',
      consentState: 'granted',
      consentVersion: '2026-12-03',
      offerId: 'offer-1',
    });

    expect(result.leadId).toBe('lead-1');
    expect(prisma.lead.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'customer@example.com',
          consentState: 'granted',
          consentVersion: '2026-12-03',
        }),
      }),
    );
    expect(prisma.trackingEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: 'LEAD',
          consentState: 'granted',
        }),
      }),
    );
  });
});
