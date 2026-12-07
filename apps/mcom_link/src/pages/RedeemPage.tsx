// RedeemPage — PRD STEP 6B
// Instant Redeem Screen: Shows redemption code + instructions
// No form needed — just display code and track redemption

import { useEffect, useState } from 'react'
import { useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom'
import { fetchPublicOffer } from '../api/storefront'
import { getAttribution, recordRedemption } from '../api/tracking'
import { customerApi, isCustomer, newIdempotencyKey } from '../api/customer'
import ConsentBanner from '../components/ConsentBanner'
import SkipLink from '../components/SkipLink'
import type { Offer } from '../types'
import StorefrontFooter from '../components/StorefrontFooter'
import FallbackPage from './FallbackPage'
import LoadingScreen from './LoadingScreen'

export default function RedeemPage() {
    const { offerId } = useParams<{ offerId: string }>()
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()
    const routerLocation = useLocation()
    const navigationState = (routerLocation.state || {}) as {
        location?: string
        rotatorItemId?: string
    }
    const locationId = navigationState.location || searchParams.get('location') || ''

    const [offer, setOffer] = useState<Offer | null>(null)
    const [loading, setLoading] = useState(true)
    const [remaining, setRemaining] = useState<number | null>(null)
    const [idempotencyKey] = useState(() => newIdempotencyKey())

    useEffect(() => {
        if (!offerId) return
        const fetchOffer = async () => {
            try {
                const data = await fetchPublicOffer(offerId)
                if (data) {
                    setOffer({
                        ...data,
                        performance: {
                            scans: data.scans || 0,
                            claims: data.claims || 0
                        },
                        redirectUrl: data.leadDestination,
                        mediaType: data.mediaType || 'image',
                        isActive: data.status === 'approved',
                    })

                    // Log the redemption. Authenticated customers get a wallet
                    // record with limits and idempotency; anonymous visitors
                    // keep the privacy-safe public tracking event.
                    const attribution = getAttribution()
                    if (isCustomer() && data.couponId) {
                        try {
                            const result = await customerApi.redeemCoupon(
                                data.couponId,
                                {
                                    idempotencyKey,
                                    sessionId: attribution?.sessionId,
                                    attributionToken: attribution?.token,
                                },
                            )
                            if (typeof result?.remainingForCustomer === 'number') {
                                setRemaining(result.remainingForCustomer)
                            }
                        } catch (error) {
                            console.warn('Customer redemption failed:', error)
                        }
                    } else {
                        recordRedemption({
                            sessionId: attribution?.sessionId,
                            attributionToken: attribution?.token,
                            promotionalItemId: data.promotionalItemId || data.id,
                            rotatorItemId: navigationState.rotatorItemId,
                        }).catch(() => undefined)
                    }
                }
            } catch (e) {
                console.error('Failed to fetch offer:', e)
            } finally {
                setLoading(false)
            }
        }
        fetchOffer()
    }, [offerId, locationId, navigationState.rotatorItemId])

    if (loading) return <LoadingScreen />

    if (!offer) {
        return <FallbackPage />
    }

    const handleCopyCode = () => {
        if (offer.redemptionCode) {
            navigator.clipboard.writeText(offer.redemptionCode)
        }
    }

    return (
        <div className="sf-container">
            <SkipLink />
            <div className="sf-wrapper">
                <header className="sf-header">
                    <div className="sf-header-inner">
                        <div className="sf-logo">
                            MCOM<span>.LINKS</span>
                        </div>
                        <button className="sf-back-btn" onClick={() => navigate(-1)}>
                            ← Back
                        </button>
                    </div>
                </header>

                <main id="main-content" className="sf-main">
                    {/* Offer Summary */}
                    <div className="sf-claim-offer-summary">
                        <div className="sf-business-name">{offer.businessName}</div>
                        <h2 className="sf-claim-headline">{offer.headline}</h2>
                    </div>

                    {/* Redemption Code Card */}
                    <div className="sf-redeem-card">
                        <div className="sf-redeem-icon">🎁</div>
                        <h3 className="sf-redeem-title">Your Redemption Code</h3>

                        <div className="sf-redeem-code-wrapper">
                            <code className="sf-redeem-code" id="redemption-code">
                                {offer.redemptionCode}
                            </code>
                            <button
                                className="sf-copy-btn"
                                onClick={handleCopyCode}
                                title="Copy to clipboard"
                                id="copy-code-btn"
                            >
                                📋
                            </button>
                        </div>

                        {offer.redemptionInstructions && (
                            <div className="sf-redeem-instructions">
                                <h4>How to redeem:</h4>
                                <p>{offer.redemptionInstructions}</p>
                            </div>
                        )}

                        {remaining !== null && (
                            <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.75rem' }}>
                                Saved to your coupon wallet. {remaining} use{remaining === 1 ? '' : 's'} remaining for you.
                            </p>
                        )}
                        {!isCustomer() && (
                            <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.75rem' }}>
                                <a href={`/customer/login?next=${encodeURIComponent(window.location.pathname)}`} style={{ color: '#2563eb', fontWeight: 700 }}>
                                    Sign in
                                </a>{' '}
                                to keep this coupon and see it later.
                            </p>
                        )}
                    </div>

                    {/* Secondary suggestion (STEP 7: Optional secondary offer suggestion) */}
                    <div className="sf-secondary-suggestion">
                        <p>Enjoyed this deal? Scan again for more offers from your local high street!</p>
                    </div>
                </main>

                <StorefrontFooter />
            </div>
            <ConsentBanner />
        </div>
    )
}
