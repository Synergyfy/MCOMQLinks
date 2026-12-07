import { ReportingService } from './reporting.service';

function makeService() {
  const prisma: any = {
    trackingEvent: {
      groupBy: jest
        .fn()
        .mockResolvedValueOnce([
          { eventType: 'IMPRESSION', _count: { _all: 100 } },
          { eventType: 'CLICK', _count: { _all: 10 } },
          { eventType: 'QR_SCAN', _count: { _all: 20 } },
        ])
        .mockResolvedValueOnce([
          { sessionId: 'a', _count: { _all: 1 } },
          { sessionId: 'b', _count: { _all: 1 } },
        ])
        .mockResolvedValueOnce([
          { customerId: 'c1', _count: { _all: 3 } },
          { customerId: 'c2', _count: { _all: 1 } },
        ]),
    },
    lead: { count: jest.fn().mockResolvedValue(4) },
    conversion: {
      count: jest.fn().mockResolvedValue(2),
      aggregate: jest.fn().mockResolvedValue({ _sum: { valueCents: 5000 } }),
    },
    couponRedemption: { count: jest.fn().mockResolvedValue(7) },
    highStreet: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const service = new ReportingService(
    prisma,
    {} as any,
    {} as any,
    {} as any,
  );
  return { service, prisma };
}

describe('ReportingService metric denominators', () => {
  it('separates impressions, scans, sessions, leads and confirmed sales', async () => {
    const { service } = makeService();
    const result = await service.overview({
      from: '2026-11-01',
      to: '2026-12-03',
    });

    expect(result.impressions).toBe(100);
    expect(result.clicks).toBe(10);
    expect(result.scans).toBe(20);
    expect(result.uniqueSessions).toBe(2);
    expect(result.leads).toBe(4);
    expect(result.conversions).toBe(2);
    expect(result.conversionValueCents).toBe(5000);
    expect(result.saves).toBe(0);
    expect(result.couponRedemptions).toBe(7);
    expect(result.identifiedCustomers).toBe(2);
    expect(result.returningCustomers).toBe(1);
    // Impressions are never treated as unique people.
    expect(result.uniqueSessions).not.toBe(result.impressions);
  });

  it('uses inclusive UTC day boundaries for date-only filters', async () => {
    const { service } = makeService();
    const result = await service.overview({
      from: '2026-11-01',
      to: '2026-12-03',
    });

    expect(result.from.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(result.to.toISOString()).toBe('2026-12-03T23:59:59.999Z');
  });
});
