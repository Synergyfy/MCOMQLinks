import { useEffect, useState } from 'react'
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

    const [slideIndex, setSlideIndex] = useState(0)

    useEffect(() => {
        setSlideIndex((current) => {
            if (includedCampaigns.length === 0) return 0
            return Math.min(current, includedCampaigns.length - 1)
        })
    }, [includedCampaigns.length])

    const activeCampaign = includedCampaigns[slideIndex]
    const activeCampaignImage =
        activeCampaign?.imageUrls?.[0] || activeCampaign?.imageUrl || null
    const showCollectionControls = includedCampaigns.length > 1
    const goToPrevious = () =>
        setSlideIndex((current) =>
            includedCampaigns.length === 0
                ? 0
                : (current - 1 + includedCampaigns.length) %
                  includedCampaigns.length,
        )
    const goToNext = () =>
        setSlideIndex((current) =>
            includedCampaigns.length === 0
                ? 0
                : (current + 1) % includedCampaigns.length,
        )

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
                            Collection banner
                        </div>
                    )}
                    <div className="sf-offer-content">
                        <div className="sf-business-name">{businessName || 'Your business'}</div>
                        <h2 className="sf-offer-headline" style={{ fontSize: '1.3rem' }}>{headline}</h2>
                        <p className="sf-offer-description">
                            {description || 'Your collection description will appear here.'}
                        </p>
                    <div style={{ marginTop: '0.9rem' }}>
                        {includedCampaigns.length === 0 || !activeCampaign ? (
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
                            <>
                                <div
                                    key={activeCampaign.id}
                                    style={{
                                        border: '1px solid #e2e8f0',
                                        borderRadius: '0.75rem',
                                        overflow: 'hidden',
                                        background: '#fff',
                                    }}
                                >
                                    {activeCampaignImage ? (
                                        <img
                                            src={activeCampaignImage}
                                            alt={activeCampaign.title}
                                            style={{
                                                width: '100%',
                                                aspectRatio: '16/9',
                                                objectFit: 'cover',
                                                display: 'block',
                                            }}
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
                                                fontSize: '0.75rem',
                                                fontWeight: 700,
                                            }}
                                        >
                                            No campaign image configured
                                        </div>
                                    )}
                                    <div style={{ padding: '0.75rem' }}>
                                        <div
                                            style={{
                                                fontSize: '0.65rem',
                                                fontWeight: 800,
                                                color: '#7c3aed',
                                                textTransform: 'uppercase',
                                                letterSpacing: '0.04em',
                                            }}
                                        >
                                            {activeCampaign.contentType}
                                        </div>
                                        <div
                                            style={{
                                                marginTop: '0.2rem',
                                                fontSize: '0.92rem',
                                                fontWeight: 800,
                                                color: '#0f172a',
                                            }}
                                        >
                                            {activeCampaign.title}
                                        </div>
                                        {activeCampaign.shortDescription && (
                                            <p
                                                style={{
                                                    margin: '0.3rem 0 0',
                                                    fontSize: '0.78rem',
                                                    color: '#64748b',
                                                    lineHeight: 1.45,
                                                }}
                                            >
                                                {activeCampaign.shortDescription}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '0.6rem',
                                        marginTop: '0.7rem',
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={goToPrevious}
                                        disabled={!showCollectionControls}
                                        aria-label="Previous campaign"
                                        style={{
                                            width: 30,
                                            height: 30,
                                            borderRadius: '50%',
                                            border: '1px solid #e2e8f0',
                                            background: '#fff',
                                            color: '#334155',
                                            fontWeight: 900,
                                            cursor: showCollectionControls ? 'pointer' : 'not-allowed',
                                            opacity: showCollectionControls ? 1 : 0.35,
                                        }}
                                    >
                                        ‹
                                    </button>
                                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                                        {includedCampaigns.map((campaign, index) => (
                                            <button
                                                key={campaign.id}
                                                type="button"
                                                onClick={() => setSlideIndex(index)}
                                                aria-label={`Show ${campaign.title}`}
                                                aria-current={index === slideIndex ? 'true' : undefined}
                                                style={{
                                                    width: 8,
                                                    height: 8,
                                                    padding: 0,
                                                    borderRadius: '50%',
                                                    border: 'none',
                                                    background:
                                                        index === slideIndex
                                                            ? '#2563eb'
                                                            : '#cbd5e1',
                                                    cursor: 'pointer',
                                                }}
                                            />
                                        ))}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={goToNext}
                                        disabled={!showCollectionControls}
                                        aria-label="Next campaign"
                                        style={{
                                            width: 30,
                                            height: 30,
                                            borderRadius: '50%',
                                            border: '1px solid #e2e8f0',
                                            background: '#fff',
                                            color: '#334155',
                                            fontWeight: 900,
                                            cursor: showCollectionControls ? 'pointer' : 'not-allowed',
                                            opacity: showCollectionControls ? 1 : 0.35,
                                        }}
                                    >
                                        ›
                                    </button>
                                </div>
                                <div
                                    style={{
                                        marginTop: '0.35rem',
                                        textAlign: 'center',
                                        fontSize: '0.7rem',
                                        fontWeight: 700,
                                        color: '#94a3b8',
                                    }}
                                >
                                    {slideIndex + 1} of {includedCampaigns.length}
                                </div>
                            </>
                        )}
                    </div>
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
