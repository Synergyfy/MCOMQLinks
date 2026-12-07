// StorefrontPage — server-driven High Street, group, business and brand
// rotator experiences.
//
// Every "next" call advances the configured strategy and records an impression
// server-side. Previous navigation walks the local history so a customer does
// not re-roll the rotator when going back.

import { useEffect, useRef, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import type { Offer } from '../types'
import { fallbackOffer } from '../constants/fallbackOffer'
import StorefrontHeader from '../components/StorefrontHeader'
import OfferCard from '../components/OfferCard'
import CTAButton from '../components/CTAButton'
import FollowGroupButton from '../components/FollowGroupButton'
import TrustBadge from '../components/TrustBadge'
import ConsentBanner from '../components/ConsentBanner'
import SkipLink from '../components/SkipLink'
import StorefrontFooter from '../components/StorefrontFooter'
import LoadingScreen from './LoadingScreen'
import FallbackPage from './FallbackPage'
import {
    getAttribution,
    getOrCreateSessionId,
    setAttribution,
    setSessionId,
    trackPublicEvent,
} from '../api/tracking'
import {
    fetchRotatorNext,
    toStorefrontOffer,
    type HighStreetFallback,
    type HighStreetRotatorSummary,
    type RotatorContextSummary,
    type StorefrontContext,
} from '../api/storefront'

export default function StorefrontPage() {
    const { locationId, slug } = useParams<{
        locationId?: string
        slug?: string
    }>()
    const { pathname } = useLocation()
    const [searchParams] = useSearchParams()
    const identifier = slug || locationId
    const contextType: StorefrontContext = pathname.startsWith('/g/')
        ? 'group'
        : pathname.startsWith('/c/')
          ? 'business'
          : pathname.startsWith('/b/')
            ? 'brand'
            : 'high-street'

    const [loading, setLoading] = useState(true)
    const [advancing, setAdvancing] = useState(false)
    const [history, setHistory] = useState<Offer[]>([])
    const [currentIndex, setCurrentIndex] = useState(0)
    const [location, setLocation] = useState<RotatorContextSummary | null>(null)
    const [rotator, setRotator] = useState<HighStreetRotatorSummary | null>(null)
    const [fallback, setFallback] = useState<HighStreetFallback | null>(null)
    const [totalEligible, setTotalEligible] = useState(0)
    const [animating, setAnimating] = useState<'next' | 'prev' | null>(null)

    const hasFetched = useRef<string | null>(null)
    const requestSeq = useRef(0)
    const animationTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const touchStart = useRef<{ x: number; y: number } | null>(null)
    const viewedItems = useRef<Set<string>>(new Set())
    const [sessionId] = useState(
        () => searchParams.get('sid') || getOrCreateSessionId(),
    )
    const attributionToken = getAttribution()?.token

    useEffect(() => {
        const sid = searchParams.get('sid')
        const token = searchParams.get('a')
        if (sid) {
            setSessionId(sid)
            const existing = getAttribution()
            setAttribution({
                sessionId: sid,
                token: token ?? existing?.token ?? null,
                qrCodeId: existing?.qrCodeId ?? null,
            })
        }
        if (searchParams.has('sid') || searchParams.has('a')) {
            const url = new URL(window.location.href)
            url.searchParams.delete('sid')
            url.searchParams.delete('a')
            window.history.replaceState(
                {},
                '',
                `${url.pathname}${url.search}${url.hash}`,
            )
        }
    }, [searchParams])

    useEffect(() => {
        if (!identifier) return
        const fetchKey = `${contextType}:${identifier}`
        if (hasFetched.current === fetchKey) return
        hasFetched.current = fetchKey
        const requestId = ++requestSeq.current

        setLoading(true)
        setHistory([])
        setCurrentIndex(0)

        fetchRotatorNext(contextType, identifier, sessionId, attributionToken ?? undefined)
            .then((response) => {
                if (requestSeq.current !== requestId) return
                setLocation(response.context)
                setRotator(response.rotator)
                setFallback(response.fallback)
                setTotalEligible(response.totalEligible)
                setHistory([toStorefrontOffer(response.item, response.context)])
                setCurrentIndex(0)
            })
            .catch((error) => {
                if (requestSeq.current !== requestId) return
                console.error('Failed to load rotator:', error)
                setHistory([fallbackOffer])
                setCurrentIndex(0)
            })
            .finally(() => {
                if (requestSeq.current === requestId) setLoading(false)
            })
    }, [identifier, sessionId, contextType])

    useEffect(() => {
        return () => {
            if (animationTimer.current) clearTimeout(animationTimer.current)
        }
    }, [])

    const animateTo = (targetIndex: number, direction: 'next' | 'prev') => {
        setAnimating(direction)
        animationTimer.current = setTimeout(() => {
            setCurrentIndex(targetIndex)
            setAnimating(null)
        }, 300)
    }

    const handleNext = async () => {
        if (animating || advancing) return

        if (currentIndex < history.length - 1) {
            animateTo(currentIndex + 1, 'next')
            return
        }

        if (!identifier) return
        setAdvancing(true)
        setAnimating('next')
        try {
            const response = await fetchRotatorNext(
                contextType,
                identifier,
                sessionId,
                attributionToken ?? undefined,
            )
            const nextOffer = toStorefrontOffer(
                response.item,
                response.context,
            )
            setLocation(response.context)
            setRotator(response.rotator)
            setFallback(response.fallback)
            setTotalEligible(response.totalEligible)
            animationTimer.current = setTimeout(() => {
                setHistory((previous) => [...previous, nextOffer])
                setCurrentIndex((previous) => previous + 1)
                setAnimating(null)
                setAdvancing(false)
            }, 300)
        } catch (error) {
            console.error('Failed to advance rotator:', error)
            setAnimating(null)
            setAdvancing(false)
        }
    }

    const handlePrev = () => {
        if (animating || advancing || currentIndex <= 0) return
        animateTo(currentIndex - 1, 'prev')
    }

    const handleTouchStart = (event: React.TouchEvent) => {
        const touch = event.touches[0]
        if (!touch) return
        touchStart.current = { x: touch.clientX, y: touch.clientY }
    }

    const handleTouchEnd = (event: React.TouchEvent) => {
        const start = touchStart.current
        touchStart.current = null
        const touch = event.changedTouches[0]
        if (!start || !touch) return
        const deltaX = touch.clientX - start.x
        const deltaY = touch.clientY - start.y
        if (Math.abs(deltaX) < 50 || Math.abs(deltaX) < Math.abs(deltaY)) {
            return
        }
        if (deltaX < 0) {
            void handleNext()
        } else {
            handlePrev()
        }
    }

    useEffect(() => {
        const offer = history[currentIndex]
        if (!offer || offer.id === 'fallback-branded') return
        const key = offer.rotatorItemId || offer.id
        if (viewedItems.current.has(key)) return
        viewedItems.current.add(key)
        void trackPublicEvent({
            eventType: 'OFFER_VIEW',
            sessionId,
            attributionToken,
            rotatorItemId: offer.rotatorItemId,
            promotionalItemId: offer.promotionalItemId || offer.id,
        }).catch(() => undefined)
    }, [history, currentIndex, sessionId, attributionToken])

    if (loading) {
        return <LoadingScreen />
    }

    const currentOffer = history[currentIndex]

    if (!currentOffer) {
        return <FallbackPage />
    }

    if (currentOffer.id === 'fallback-branded') {
        return <FallbackPage offer={currentOffer} />
    }

    const exposureType =
        location?.scope === 'national'
            ? 'national'
            : location?.type === 'GROUP'
              ? 'group'
              : location?.type === 'BRAND'
                ? 'national'
                : 'hyperlocal'
    const dotWindowStart = Math.max(0, history.length - 8)
    const canGoBack = currentIndex > 0
    const canAdvance = currentIndex < history.length - 1 || totalEligible > 1

    return (
        <div className="sf-container">
            <SkipLink />
            <div className="sf-wrapper">
                <StorefrontHeader
                    locationName={location?.name ?? 'MCOMLINKS'}
                    campaignName={location?.campaignName ?? 'Local Discovery'}
                    exposureType={exposureType}
                />

                <main
                    id="main-content"
                    className="sf-main sf-rotator-main"
                    onTouchStart={handleTouchStart}
                    onTouchEnd={handleTouchEnd}
                >
                    {(canAdvance || canGoBack) && (
                        <>
                            {canGoBack && (
                                <button
                                    className="sf-nav-btn sf-nav-prev"
                                    onClick={handlePrev}
                                    disabled={!!animating || advancing}
                                    aria-label="Previous offer"
                                >
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                                </button>
                            )}
                            {canAdvance && (
                                <button
                                    className="sf-nav-btn sf-nav-next"
                                    onClick={() => void handleNext()}
                                    disabled={!!animating || advancing}
                                    aria-label="Next offer"
                                >
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
                                </button>
                            )}

                            {history.length > 1 && (
                                <div className="sf-pagination">
                                    {history.slice(dotWindowStart).map((offer, idx) => (
                                        <span
                                            key={`${offer.id}-${dotWindowStart + idx}`}
                                            className={`sf-dot ${dotWindowStart + idx === currentIndex ? 'active' : ''}`}
                                        />
                                    ))}
                                </div>
                            )}
                        </>
                    )}

                    <div className={`sf-card-container ${animating ? `animating-${animating}` : ''}`}>
                        <OfferCard offer={currentOffer} key={`${currentOffer.id}-${currentIndex}`} />
                    </div>

                    <div className="sf-cta-section">
                        <CTAButton
                            offer={currentOffer}
                            locationId={location?.id ?? identifier ?? ''}
                        />
                        {contextType === 'group' && location?.id && (
                            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.75rem' }}>
                                <FollowGroupButton groupId={location.id} />
                            </div>
                        )}
                    </div>

                    {(rotator || totalEligible > 0) && (
                        <p
                            style={{
                                textAlign: 'center',
                                fontSize: '0.72rem',
                                color: '#64748b',
                                fontWeight: 700,
                                marginTop: '0.75rem',
                            }}
                        >
                            {rotator?.name ?? 'High Street Rotator'}
                            {totalEligible > 0
                                ? ` · ${totalEligible} participating offer${totalEligible === 1 ? '' : 's'}`
                                : ''}
                        </p>
                    )}

                    {fallback?.type === 'expired' && (
                        <p
                            style={{
                                textAlign: 'center',
                                fontSize: '0.75rem',
                                color: '#64748b',
                                marginTop: '0.5rem',
                            }}
                        >
                            {fallback.message}
                        </p>
                    )}
                </main>

                <TrustBadge />
                <StorefrontFooter />
            </div>
            <ConsentBanner />
        </div>
    )
}
