import { useEffect, useRef } from 'react'
import { getAttribution, trackPublicEvent } from '../api/tracking'
import type { Offer } from '../types'

interface OfferCardProps {
    offer: Offer
}

export default function OfferCard({ offer }: Readonly<OfferCardProps>) {
    const secondsViewed = useRef(0)

    // Time-on-offer only; the rotator view is recorded when the card renders.
    useEffect(() => {
        const timer = setInterval(() => {
            secondsViewed.current += 1
        }, 1000)

        return () => {
            clearInterval(timer)
            if (secondsViewed.current > 2) {
                const attribution = getAttribution()
                void trackPublicEvent({
                    eventType: 'ENGAGEMENT',
                    sessionId: attribution?.sessionId,
                    attributionToken: attribution?.token,
                    rotatorItemId: offer.rotatorItemId,
                    promotionalItemId: offer.promotionalItemId || offer.id,
                    metadata: { duration: secondsViewed.current },
                }).catch(() => undefined)
            }
        }
    }, [offer.id, offer.promotionalItemId, offer.rotatorItemId])

    const handleDirections = () => {
        const attribution = getAttribution()
        void trackPublicEvent({
            eventType: 'DIRECTIONS',
            sessionId: attribution?.sessionId,
            attributionToken: attribution?.token,
            rotatorItemId: offer.rotatorItemId,
            promotionalItemId: offer.promotionalItemId || offer.id,
        }).catch(() => undefined)

        const query = offer.businessName
        window.open(
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
            '_blank',
        )
    }

    return (
        <div className="sf-offer-card">
            <div className="sf-offer-image-wrapper">
                {offer.mediaType === 'video' ? (
                    <video
                        src={offer.videoUrl}
                        className="sf-offer-image"
                        autoPlay
                        loop
                        muted
                        playsInline
                        style={{ objectFit: 'cover' }}
                    />
                ) : (
                    <img
                        src={offer.imageUrl}
                        alt={offer.headline}
                        className="sf-offer-image"
                        loading="eager"
                    />
                )}
                {offer.isPremium && (
                    <div className="sf-premium-badge">⭐ Featured</div>
                )}
            </div>

            <div className="sf-offer-content">
                <div className="sf-business-meta">
                    <div className="sf-business-name">{offer.businessName}</div>
                </div>

                <h1 className="sf-offer-headline">{offer.headline}</h1>
                <p className="sf-offer-description">{offer.description}</p>
                {offer.disclosure && (
                    <p style={{ margin: '0.4rem 0 0', fontSize: '0.7rem', fontWeight: 700, color: '#92400e' }}>
                        {offer.disclosure}
                    </p>
                )}

                <div className="sf-intent-grid" style={{ display: 'flex', justifyContent: 'center' }}>
                    <button className="sf-intent-btn" onClick={handleDirections} style={{ width: '100%', maxWidth: '280px', justifyContent: 'center', background: '#f8fafc' }}>
                        <span className="sf-intent-icon">📍</span>
                        <span style={{ fontWeight: 800 }}>Getting Here</span>
                    </button>
                </div>
            </div>
        </div>
    )
}
