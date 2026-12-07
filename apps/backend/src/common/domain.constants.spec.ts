import {
  canTransitionCampaign,
  canTransitionCampaignParticipant,
  canTransitionCampaignRequest,
  canTransitionContent,
  CAMPAIGN_PARTICIPANT_STATUS,
  CAMPAIGN_REQUEST_STATUS,
  CAMPAIGN_STATUS,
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

  it('allows the campaign lifecycle and blocks completion rollback', () => {
    expect(
      canTransitionCampaign(CAMPAIGN_STATUS.DRAFT, CAMPAIGN_STATUS.CONFIGURED),
    ).toBe(true);
    expect(
      canTransitionCampaign(CAMPAIGN_STATUS.CONFIGURED, CAMPAIGN_STATUS.ACTIVE),
    ).toBe(true);
    expect(
      canTransitionCampaign(CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.PAUSED),
    ).toBe(true);
    expect(
      canTransitionCampaign(CAMPAIGN_STATUS.PAUSED, CAMPAIGN_STATUS.ACTIVE),
    ).toBe(true);
    expect(
      canTransitionCampaign(CAMPAIGN_STATUS.ACTIVE, CAMPAIGN_STATUS.COMPLETED),
    ).toBe(true);
    expect(
      canTransitionCampaign(CAMPAIGN_STATUS.COMPLETED, CAMPAIGN_STATUS.ACTIVE),
    ).toBe(false);
  });

  it('keeps campaign participant statuses explicit', () => {
    expect(
      canTransitionCampaignParticipant(
        CAMPAIGN_PARTICIPANT_STATUS.NOMINATED,
        CAMPAIGN_PARTICIPANT_STATUS.APPROVED,
      ),
    ).toBe(true);
    expect(
      canTransitionCampaignParticipant(
        CAMPAIGN_PARTICIPANT_STATUS.APPROVED,
        CAMPAIGN_PARTICIPANT_STATUS.INCLUDED,
      ),
    ).toBe(true);
    expect(
      canTransitionCampaignParticipant(
        CAMPAIGN_PARTICIPANT_STATUS.REMOVED,
        CAMPAIGN_PARTICIPANT_STATUS.INCLUDED,
      ),
    ).toBe(false);
  });
});
