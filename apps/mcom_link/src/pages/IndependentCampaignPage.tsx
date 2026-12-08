import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchPublicCollection, campaignToOffer } from '../api/storefront'
import { getAttribution, trackPublicEvent } from '../api/tracking'
import type { Campaign, Offer } from '../types'
import StorefrontHeader from '../components/StorefrontHeader'
import StorefrontFooter from '../components/StorefrontFooter'
import CampaignCard from '../components/CampaignCard'
import CTAButton from '../components/CTAButton'
import LoadingScreen from './LoadingScreen'
import FallbackPage from './FallbackPage'
import ConsentBanner from '../components/ConsentBanner'
import SkipLink from '../components/SkipLink'

interface CollectionResponse {
    campaign: Record<string, unknown>
    items: Array<Record<string, unknown>>
}

export default function IndependentCampaignPage() {
    const { slug } = useParams<{ slug: string }>()
    const [collection, setCollection] = useState<CollectionResponse | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (!slug) {
            setLoading(false)
            return
        }
        fetchPublicCollection(slug)
            .then((data) => setCollection(data as unknown as CollectionResponse))
            .catch((error) => {
                console.error('Failed to load independent campaign:', error)
                setCollection(null)
            })
            .finally(() => setLoading(false))
    }, [slug])

    useEffect(() => {
        if (!collection) return
        const header = collection.campaign as unknown as Campaign
        if (header.contentType === 'COLLECTION') return
        const attribution = getAttribution()
        void trackPublicEvent({
            eventType: 'CAMPAIGN_VIEW',
            campaignId: header.id,
            sessionId: attribution?.sessionId,
            attributionToken: attribution?.token,
        }).catch(() => undefined)
    }, [collection])

    if (loading) return <LoadingScreen />
    if (!collection) return <FallbackPage />

    const header = collection.campaign as unknown as Campaign
    const items = collection.items as unknown as Campaign[]
    const isCollection = header.contentType === 'COLLECTION'
    const offer = campaignToOffer(header)

    if (!isCollection) {
        return (
            <div className="sf-container">
                <SkipLink />
                <div className="sf-wrapper">
                    <StorefrontHeader
                        locationName={header.business?.name ?? 'McomQLink'}
                        campaignName={header.name}
                        exposureType="hyperlocal"
                    />
                    <main id="main-content" className="sf-main">
                        <CampaignCard offer={offer} />
                        <div className="sf-cta-section">
                            <CTAButton offer={offer} locationId="" />
                        </div>
                    </main>
                    <StorefrontFooter />
                </div>
                <ConsentBanner />
            </div>
        )
    }

    return (
        <div className="sf-container">
            <SkipLink />
            <div className="sf-wrapper">
                <StorefrontHeader
                    locationName={header.business?.name ?? 'McomQLink'}
                    campaignName={header.name}
                    exposureType="hyperlocal"
                />
                <main id="main-content" className="sf-main">
                    <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                        <h1 style={{ margin: '0 0 0.4rem', fontSize: '1.6rem', fontWeight: 900 }}>
                            {header.title || header.name}
                        </h1>
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.9rem' }}>
                            {header.shortDescription}
                        </p>
                    </div>

                    {items.length === 0 ? (
                        <div className="sf-offer-card" style={{ padding: '2rem', textAlign: 'center' }}>
                            <p style={{ color: '#64748b', margin: 0 }}>
                                No campaigns are active in this collection right now.
                            </p>
                        </div>
                    ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
                            {items.map((campaign) => {
                                const offer: Offer = campaignToOffer(campaign)
                                return (
                                    <Link
                                        key={campaign.id}
                                        to={`/campaign/${campaign.slug}`}
                                        style={{ textDecoration: 'none', color: 'inherit' }}
                                    >
                                        <div className="sf-offer-card" style={{ height: '100%' }}>
                                            {offer.imageUrl && (
                                                <div className="sf-offer-image-wrapper">
                                                    <img
                                                        src={offer.imageUrl}
                                                        alt={offer.headline}
                                                        className="sf-offer-image"
                                                        loading="lazy"
                                                    />
                                                </div>
                                            )}
                                            <div className="sf-offer-content">
                                                <div className="sf-business-name">{offer.businessName}</div>
                                                <h2 className="sf-offer-headline" style={{ fontSize: '1.05rem' }}>
                                                    {offer.headline}
                                                </h2>
                                                <p className="sf-offer-description">{offer.description}</p>
                                                {offer.externalCouponCode && (
                                                    <div style={{ marginTop: '0.5rem', fontSize: '0.78rem', fontWeight: 800, color: '#475569' }}>
                                                        Code: {offer.externalCouponCode}
                                                    </div>
                                                )}
                                                <div style={{ marginTop: '0.75rem', fontWeight: 800, color: '#2563eb', fontSize: '0.85rem' }}>
                                                    {offer.ctaLabel} →
                                                </div>
                                            </div>
                                        </div>
                                    </Link>
                                )
                            })}
                        </div>
                    )}
                </main>
                <StorefrontFooter />
            </div>
            <ConsentBanner />
        </div>
    )
}
