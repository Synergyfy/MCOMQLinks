import { useState } from 'react'
import type { Offer } from '../types'
import CampaignGallery from './CampaignGallery'

interface CampaignCardProps {
    offer: Offer
}

export default function CampaignCard({ offer }: CampaignCardProps) {
    const [copied, setCopied] = useState(false)

    const copyCode = async () => {
        if (!offer.externalCouponCode) return
        await navigator.clipboard.writeText(offer.externalCouponCode)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1800)
    }

    return (
        <div className="sf-offer-card">
            <CampaignGallery
                images={offer.imageUrls}
                imageUrl={offer.imageUrl}
                alt={offer.headline}
                eager
            />
            <div className="sf-offer-content">
                <div className="sf-business-name">{offer.businessName}</div>
                <h1 className="sf-offer-headline">{offer.headline}</h1>
                <p className="sf-offer-description">{offer.description}</p>

                {(offer.category || offer.duration) && (
                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.5rem', fontSize: '0.78rem', color: '#64748b', fontWeight: 700 }}>
                        {offer.category && <span>{offer.category}</span>}
                        {offer.duration && <span>{offer.duration}</span>}
                    </div>
                )}

                {offer.externalCouponCode && (
                    <div
                        style={{
                            marginTop: '1rem',
                            padding: '0.75rem 0.9rem',
                            border: '1px dashed #94a3b8',
                            borderRadius: '0.65rem',
                            background: '#f8fafc',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.65rem',
                            flexWrap: 'wrap',
                        }}
                    >
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '0.65rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                                Your coupon code
                            </div>
                            <div style={{ fontSize: '1.05rem', fontWeight: 900, letterSpacing: '0.06em' }}>
                                {offer.externalCouponCode}
                            </div>
                        </div>
                        <button
                            type="button"
                            className="sf-cta-button"
                            style={{ width: 'auto', padding: '0.45rem 0.9rem' }}
                            onClick={() => void copyCode()}
                        >
                            {copied ? 'Copied' : 'Copy'}
                        </button>
                    </div>
                )}

                {offer.instructions && offer.instructions.length > 0 && (
                    <div style={{ marginTop: '1rem' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                            How to claim
                        </div>
                        <ol style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: '0.5rem' }}>
                            {offer.instructions.map((step, index) => (
                                <li key={index} style={{ fontSize: '0.82rem', color: '#475569', lineHeight: 1.5 }}>
                                    <strong>{step.title}</strong>
                                    {step.body ? <div>{step.body}</div> : null}
                                </li>
                            ))}
                        </ol>
                    </div>
                )}

                {offer.disclosure && (
                    <p style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.75rem' }}>
                        {offer.disclosure}
                    </p>
                )}
            </div>
        </div>
    )
}
