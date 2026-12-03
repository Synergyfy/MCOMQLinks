import {
  canTransitionCampaignRequest,
  canTransitionContent,
  CAMPAIGN_REQUEST_STATUS,
  CONTENT_STATUS,
  normalizeRole,
} from './domain.constants';

describe('Phase 1 domain state machines', () => {
  it('allows the content happy path and blocks invalid jumps', () => {
    expect(
      canTransitionContent(CONTENT_STATUS.DRAFT, CONTENT_STATUS.SUBMITTED),
    ).toBe(true);
    expect(
      canTransitionContent(CONTENT_STATUS.SUBMITTED, CONTENT_STATUS.APPROVED),
    ).toBe(true);
    expect(
      canTransitionContent(CONTENT_STATUS.APPROVED, CONTENT_STATUS.ACTIVE),
    ).toBe(true);
    expect(
      canTransitionContent(CONTENT_STATUS.ACTIVE, CONTENT_STATUS.PAUSED),
    ).toBe(true);

    expect(
      canTransitionContent(CONTENT_STATUS.DRAFT, CONTENT_STATUS.APPROVED),
    ).toBe(false);
    expect(
      canTransitionContent(CONTENT_STATUS.COMPLETED, CONTENT_STATUS.ACTIVE),
    ).toBe(false);
  });

  it('allows the campaign request happy path and blocks invalid jumps', () => {
    expect(
      canTransitionCampaignRequest(
        CAMPAIGN_REQUEST_STATUS.DRAFT,
        CAMPAIGN_REQUEST_STATUS.SUBMITTED,
      ),
    ).toBe(true);
    expect(
      canTransitionCampaignRequest(
        CAMPAIGN_REQUEST_STATUS.SUBMITTED,
        CAMPAIGN_REQUEST_STATUS.APPROVED,
      ),
    ).toBe(true);
    expect(
      canTransitionCampaignRequest(
        CAMPAIGN_REQUEST_STATUS.APPROVED,
        CAMPAIGN_REQUEST_STATUS.SUBMITTED,
      ),
    ).toBe(false);
  });

  it('normalises roles without granting non-business access', () => {
    expect(normalizeRole('business')).toBe('BUSINESS');
    expect(normalizeRole('admin')).toBe('ADMIN');
    expect(normalizeRole('account_manager')).not.toBe('BUSINESS');
    expect(normalizeRole(null)).toBe('BUSINESS');
  });
});
