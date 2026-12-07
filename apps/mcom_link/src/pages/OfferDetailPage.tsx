import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { fetchPublicOffer } from '../api/storefront'
import type { Offer } from '../types'
import StorefrontHeader from '../components/StorefrontHeader'
import CTAButton from '../components/CTAButton'
import StorefrontFooter from '../components/StorefrontFooter'
import LoadingScreen from './LoadingScreen'
import FallbackPage from './FallbackPage'
import ConsentBanner from '../components/ConsentBanner'
import SkipLink from '../components/SkipLink'
import SaveOfferButton from '../components/SaveOfferButton'
import FollowBusinessButton from '../components/FollowBusinessButton'
import { getAttribution, trackPublicEvent } from '../api/tracking'

export default function OfferDetailPage() {
    const { promotionalItemId } = useParams<{ promotionalItemId: string }>()
    const [offer, setOffer] = useState<Offer | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (!promotionalItemId) {
            setLoading(false)
            return
        }
        const fetchOffer = async () => {
            try {
                const data = await fetchPublicOffer(promotionalItemId)
                if (data) {
                    setOffer({
                        ...data,
                        id: data.id,
                        businessName: data.businessName || 'MCOMLINKS',
                        headline: data.headline || 'Local offer',
                        description: data.description || '',
                        imageUrl: data.imageUrl || '',
                        mediaType: data.mediaType === 'video' ? 'video' : 'image',
                        ctaType: data.ctaType || 'redirect',
                        ctaLabel: data.ctaLabel || 'Find out more',
                        leadDestination: data.leadDestination || data.redirectUrl,
                        status: ['approved', 'scheduled', 'active'].includes(data.status) ? 'approved' : 'draft',
                        visibility: 'hyperlocal',
                        isPremium: Boolean(data.isPremium),
                        startDate: data.startDate || new Date().toISOString(),
                        endDate: data.endDate || new Date('2099-12-31').toISOString(),
                    })
                    const attribution = getAttribution()
                    void trackPublicEvent({
                        eventType: 'OFFER_VIEW',
                        promotionalItemId: data.id,
                        sessionId: attribution?.sessionId,
                        attributionToken: attribution?.token,
                    }).catch(() => undefined)
                }
            } catch (error) {
                console.error('Failed to load offer:', error)
            } finally {
                setLoading(false)
            }
        }
        void fetchOffer()
    }, [promotionalItemId])

    if (loading) return <LoadingScreen />
    if (!offer) return <FallbackPage />

    return (
        <div className="sf-container">
            <SkipLink />
            <div className="sf-wrapper">
                <StorefrontHeader
                    locationName="MCOMLINKS"
                    campaignName="Promotional offer"
                    exposureType="hyperlocal"
                />
                <main id="main-content" className="sf-main">
                    <div className="sf-offer-card">
                        <div className="sf-offer-image-wrapper">
                            <img
                                src={offer.imageUrl}
                                alt={offer.headline}
                                className="sf-offer-image"
                                loading="eager"
                            />
                        </div>
                        <div className="sf-offer-content">
                            <div className="sf-business-name">{offer.businessName}</div>
                            <h1 className="sf-offer-headline">{offer.headline}</h1>
                            <p className="sf-offer-description">{offer.description}</p>
                            {offer.disclosure && (
                                <p style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                    {offer.disclosure}
                                </p>
                            )}
                        </div>
                    </div>
                    <div className="sf-cta-section">
                        <CTAButton offer={offer} locationId={offer.highStreetId || ''} />
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                            <SaveOfferButton promotionalItemId={dataPromotionalItemId(offer)} />
                            {offer.businessId && (
                                <FollowBusinessButton businessId={offer.businessId} />
                            )}
                        </div>
                    </div>
                </main>
                <StorefrontFooter />
            </div>
            <ConsentBanner />
        </div>
    )
}

function dataPromotionalItemId(offer: Offer) {
    return offer.promotionalItemId || offer.id
}
