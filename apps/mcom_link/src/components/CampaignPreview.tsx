import type { Campaign } from '../types'
import CampaignGallery from './CampaignGallery'

export interface CampaignPreviewDraft {
    name: string
    contentType: string
    placement: string
    title: string
    description: string
    imageUrl: string
    imageUrls?: string[]
    ctaLabel: string
    category: string
    duration: string
    price: string
    originalPrice: string
    externalCouponCode: string
    destinationUrl: string
    steps: Array<{ title: string; body: string }>
}

interface CampaignPreviewProps {
    draft: CampaignPreviewDraft
    businessName: string
    includedCampaigns: Campaign[]
}

export default function CampaignPreview({
    draft,
    businessName,
    includedCampaigns,
}: CampaignPreviewProps) {
    const isCollection = draft.contentType === 'COLLECTION'
    const headline = draft.title.trim() || draft.name.trim() || 'Your campaign headline'
    const description = draft.description.trim()
    const price = draft.price ? Number(draft.price) : null

    return (
        <div>
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    alignItems: 'center',
                    marginBottom: '0.75rem',
                }}
            >
                <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>
                        Live public preview
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        This is how customers will see it.
                    </div>
                </div>
                <span
                    style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '0.2rem 0.55rem',
                        borderRadius: '999px',
                        background: '#eff6ff',
                        color: '#1d4ed8',
                    }}
                >
                    {draft.placement.replace('_', ' ')}
                </span>
            </div>

            {isCollection ? (
                <div className="sf-offer-card" style={{ padding: '1rem' }}>
                    <div className="sf-offer-content">
                        <div className="sf-business-name">{businessName || 'Your business'}</div>
                        <h2 className="sf-offer-headline" style={{ fontSize: '1.3rem' }}>{headline}</h2>
                        <p className="sf-offer-description">
                            {description || 'Your collection description will appear here.'}
                        </p>
                    </div>
                    <div style={{ display: 'grid', gap: '0.6rem', marginTop: '0.9rem' }}>
                        {includedCampaigns.length === 0 ? (
                            <div
                                style={{
                                    padding: '1rem',
                                    borderRadius: '0.6rem',
                                    border: '1px dashed #cbd5e1',
                                    color: '#94a3b8',
                                    fontSize: '0.8rem',
                                    textAlign: 'center',
                                }}
                            >
                                Select past campaigns to add them to this collection.
                            </div>
                        ) : (
                            includedCampaigns.map((campaign) => (
                                <div
                                    key={campaign.id}
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: '70px 1fr',
                                        gap: '0.6rem',
                                        alignItems: 'center',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: '0.6rem',
                                        padding: '0.5rem',
                                    }}
                                >
                                    {campaign.imageUrl ? (
                                        <img
                                            src={campaign.imageUrl}
                                            alt={campaign.title}
                                            style={{ width: '70px', height: '52px', objectFit: 'cover', borderRadius: '0.4rem' }}
                                        />
                                    ) : (
                                        <div style={{ width: '70px', height: '52px', background: '#f1f5f9', borderRadius: '0.4rem' }} />
                                    )}
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: '0.82rem', fontWeight: 800 }}>{campaign.title}</div>
                                        <div style={{ fontSize: '0.72rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {campaign.contentType}
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            ) : (
                <div className="sf-offer-card">
                    {draft.imageUrl || (draft.imageUrls && draft.imageUrls.length) ? (
                        <CampaignGallery
                            images={draft.imageUrls}
                            imageUrl={draft.imageUrl}
                            alt={headline}
                            eager
                        />
                    ) : (
                        <div
                            style={{
                                width: '100%',
                                aspectRatio: '16/9',
                                background: '#f1f5f9',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#94a3b8',
                                fontWeight: 700,
                            }}
                        >
                            Campaign banner
                        </div>
                    )}
                    <div className="sf-offer-content">
                        <div className="sf-business-name">{businessName || 'Your business'}</div>
                        <h2 className="sf-offer-headline" style={{ fontSize: '1.35rem' }}>{headline}</h2>
                        <p className="sf-offer-description">
                            {description || 'Your campaign description will appear here.'}
                        </p>

                        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.65rem', alignItems: 'center' }}>
                            {draft.contentType === 'PRODUCT' && (
                                <span className="db-badge db-badge-approved">Product</span>
                            )}
                            {draft.contentType === 'SERVICE' && (
                                <span className="db-badge db-badge-approved">Service</span>
                            )}
                            {draft.contentType === 'COUPON' && (
                                <span className="db-badge db-badge-pending">Coupon</span>
                            )}
                            {draft.contentType === 'OFFER' && (
                                <span className="db-badge db-badge-pending">Offer</span>
                            )}
                            {draft.category && (
                                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>
                                    {draft.category}
                                </span>
                            )}
                            {draft.duration && (
                                <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700 }}>
                                    {draft.duration}
                                </span>
                            )}
                            {price != null && (
                                <span style={{ fontSize: '0.95rem', fontWeight: 900 }}>
                                    £{price.toFixed(2)}
                                </span>
                            )}
                        </div>

                        {draft.externalCouponCode && (
                            <div
                                style={{
                                    marginTop: '0.9rem',
                                    padding: '0.7rem 0.85rem',
                                    border: '1px dashed #94a3b8',
                                    borderRadius: '0.6rem',
                                    background: '#f8fafc',
                                }}
                            >
                                <div style={{ fontSize: '0.62rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                                    Coupon code
                                </div>
                                <div style={{ fontSize: '1rem', fontWeight: 900, letterSpacing: '0.06em' }}>
                                    {draft.externalCouponCode}
                                </div>
                            </div>
                        )}

                        {draft.steps.length > 0 && (
                            <div style={{ marginTop: '0.9rem' }}>
                                <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                                    How to claim
                                </div>
                                <ol style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.4rem' }}>
                                    {draft.steps.map((step, index) => (
                                        <li key={index} style={{ fontSize: '0.8rem', color: '#475569' }}>
                                            <strong>{step.title || `Step ${index + 1}`}</strong>
                                            {step.body ? <div>{step.body}</div> : null}
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        )}

                        <div
                            style={{
                                marginTop: '1rem',
                                padding: '0.7rem 1rem',
                                borderRadius: '0.6rem',
                                background: '#2563eb',
                                color: '#fff',
                                fontWeight: 800,
                                textAlign: 'center',
                            }}
                        >
                            {draft.ctaLabel || 'Find out more'} →
                        </div>
                        {draft.destinationUrl && (
                            <div style={{ marginTop: '0.4rem', fontSize: '0.68rem', color: '#94a3b8', textAlign: 'center', wordBreak: 'break-all' }}>
                                {draft.destinationUrl}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
