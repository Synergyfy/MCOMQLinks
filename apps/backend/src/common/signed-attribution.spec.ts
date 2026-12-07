import {
  signAttribution,
  verifyAttribution,
} from './signed-attribution';

describe('signed attribution tokens', () => {
  beforeAll(() => {
    process.env.TRACKING_SIGNING_SECRET = 'test-secret';
  });

  afterAll(() => {
    delete process.env.TRACKING_SIGNING_SECRET;
  });

  const payload = {
    qrCodeId: 'qr-1',
    dynamicLinkId: 'link-1',
    sessionId: 'session-1',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 60_000,
  };

  it('round-trips a valid token', () => {
    const token = signAttribution(payload);
    expect(token).toBeTruthy();
    expect(verifyAttribution(token)).toEqual(payload);
  });

  it('rejects a tampered token', () => {
    const token = signAttribution(payload)!;
    const [body, signature] = token.split('.');
    expect(
      verifyAttribution(`${body.slice(0, -1)}x.${signature}`),
    ).toBeNull();
  });

  it('rejects an expired token', () => {
    const token = signAttribution({
      ...payload,
      issuedAt: Date.now() - 120_000,
      expiresAt: Date.now() - 60_000,
    });
    expect(verifyAttribution(token)).toBeNull();
  });
});
