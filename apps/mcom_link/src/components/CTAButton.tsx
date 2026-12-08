import { useLocation, useNavigate } from 'react-router-dom'
import { getAttribution, trackPublicEvent } from '../api/tracking'
import type { Offer } from '../types'

interface CTAButtonProps {
    offer: Offer
    locationId: string
}

export default function CTAButton({ offer, locationId }: CTAButtonProps) {
    const navigate = useNavigate()
    const location = useLocation()
    const destination = offer.leadDestination || offer.redirectUrl || ''
    const onCampaignPage = location.pathname.startsWith('/campaign/')

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()

        const attribution = getAttribution()
        void trackPublicEvent({
            eventType: 'CLICK',
            sessionId: attribution?.sessionId,
            attributionToken: attribution?.token,
            rotatorItemId: offer.rotatorItemId,
            campaignId: offer.campaignId || offer.id,
            action: offer.ctaType,
            destinationUrl: destination || undefined,
        }).catch((err) => {
            console.error('Failed to track click:', err)
        })

        // The CTA belongs to the campaign's configured destination. Open it
        // directly in a new tab instead of routing through an intermediate
        // campaign detail page.
        if (destination) {
            window.open(destination, '_blank', 'noopener,noreferrer')
            return
        }

        if (!onCampaignPage && offer.campaignSlug) {
            navigate(`/campaign/${offer.campaignSlug}`)
        }
    }

    return (
        <form className="sf-cta-wrap" onSubmit={handleSubmit}>
            <button type="submit" className="sf-cta-button" id={`cta-${offer.id}`}>
                <span className="sf-cta-label">{offer.ctaLabel}</span>
                <span className="sf-cta-arrow">→</span>
            </button>
            <span className="db-help" style={{ display: 'block', textAlign: 'center', marginTop: '0.4rem', color: '#94a3b8' }}>
                {locationId ? 'You are viewing a local High Street campaign' : 'McomQLink'}
            </span>
        </form>
    )
}
