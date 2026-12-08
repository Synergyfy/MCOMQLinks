import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { fetchPublicCampaign, campaignToOffer } from '../api/storefront'
import type { Campaign, Offer } from '../types'
import StorefrontHeader from '../components/StorefrontHeader'
import CampaignCard from '../components/CampaignCard'
import CTAButton from '../components/CTAButton'
import StorefrontFooter from '../components/StorefrontFooter'
import LoadingScreen from './LoadingScreen'
import FallbackPage from './FallbackPage'
import ConsentBanner from '../components/ConsentBanner'
import SkipLink from '../components/SkipLink'
import { getAttribution, trackPublicEvent } from '../api/tracking'

export default function CampaignDetailPage() {
    const { slug } = useParams<{ slug: string }>()
    const [offer, setOffer] = useState<Offer | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        if (!slug) {
            setLoading(false)
            return
        }
        const load = async () => {
            try {
                const data = await fetchPublicCampaign(slug)
                const mapped = campaignToOffer(data as Campaign)
                setOffer(mapped)
                const attribution = getAttribution()
                void trackPublicEvent({
                    eventType: 'CAMPAIGN_VIEW',
                    campaignId: mapped.campaignId,
                    sessionId: attribution?.sessionId,
                    attributionToken: attribution?.token,
                }).catch(() => undefined)
            } catch (error) {
                console.error('Failed to load campaign:', error)
            } finally {
                setLoading(false)
            }
        }
        void load()
    }, [slug])

    if (loading) return <LoadingScreen />
    if (!offer) return <FallbackPage />

    return (
        <div className="sf-container">
            <SkipLink />
            <div className="sf-wrapper">
                <StorefrontHeader
                    locationName={offer.businessName}
                    campaignName="Campaign"
                    exposureType="hyperlocal"
                />
                <main id="main-content" className="sf-main">
                    <CampaignCard offer={offer} />
                    <div className="sf-cta-section">
                        <CTAButton offer={offer} locationId={offer.highStreetId || ''} />
                    </div>
                </main>
                <StorefrontFooter />
            </div>
            <ConsentBanner />
        </div>
    )
}
