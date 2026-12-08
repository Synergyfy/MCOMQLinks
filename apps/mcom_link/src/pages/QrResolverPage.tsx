import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
    getOrCreateSessionId,
    getAttribution,
    resolveQrCode,
    setAttribution,
} from '../api/tracking'

interface ResolveState {
    loading: boolean
    message: string | null
    title: string
}

export default function QrResolverPage() {
    const { publicCode } = useParams<{ publicCode: string }>()
    const navigate = useNavigate()
    const [state, setState] = useState<ResolveState>({
        loading: true,
        message: null,
        title: 'Opening your local offer',
    })

    useEffect(() => {
        let cancelled = false

        const resolve = async () => {
            if (!publicCode) {
                setState({
                    loading: false,
                    message: 'This code is not recognised.',
                    title: 'QR code not found',
                })
                return
            }

            try {
                const existing = getAttribution()
                const sessionId = existing?.sessionId || getOrCreateSessionId()
                const response = await resolveQrCode(publicCode, sessionId)
                if (cancelled) return

                if (response?.destination?.path) {
                    const session =
                        response.attribution?.sessionId || sessionId
                    setAttribution({
                        sessionId: session,
                        token: response.attribution?.token ?? null,
                        qrCodeId: response.qrCodeId ?? null,
                        dynamicLinkId: null,
                    })
                    const params = new URLSearchParams({ sid: session })
                    if (response.attribution?.token) {
                        params.set('a', response.attribution.token)
                    }
                    navigate(
                        `${response.destination.path}?${params.toString()}`,
                        { replace: true },
                    )
                    return
                }

                setState({
                    loading: false,
                    title: 'This promotion is not available',
                    message:
                        response?.fallback?.message ||
                        'Please try another code or check back soon.',
                })
            } catch (error) {
                if (cancelled) return
                console.error('Failed to resolve QR code:', error)
                setState({
                    loading: false,
                    title: 'This promotion is not available',
                    message: 'Please try another code or check back soon.',
                })
            }
        }

        void resolve()
        return () => {
            cancelled = true
        }
    }, [navigate, publicCode])

    return (
        <div className="sf-container">
            <div className="sf-wrapper">
                <header className="sf-header">
                    <div className="sf-header-inner">
                        <div className="sf-logo">
                            MCOMQ<span>.LINKS</span>
                        </div>
                    </div>
                </header>
                <main className="sf-main">
                    <div
                        className="sf-offer-card sf-fallback-card"
                        style={{ padding: '2rem', textAlign: 'center' }}
                    >
                        {state.loading ? (
                            <>
                                <div className="sf-loading-spinner" style={{ margin: '0 auto 1rem' }}>
                                    <div className="sf-spinner-ring"></div>
                                </div>
                                <h1 className="sf-offer-headline">{state.title}</h1>
                                <p className="sf-offer-description">
                                    Finding the promotion linked to this code.
                                </p>
                            </>
                        ) : (
                            <>
                                <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>🔗</div>
                                <h1 className="sf-offer-headline">{state.title}</h1>
                                <p className="sf-offer-description">{state.message}</p>
                                <a href="/" className="sf-cta-button" style={{ marginTop: '1rem', display: 'inline-flex' }}>
                                    <span className="sf-cta-label">Back to MCOMQLINKS</span>
                                    <span className="sf-cta-arrow">→</span>
                                </a>
                            </>
                        )}
                    </div>
                </main>
            </div>
        </div>
    )
}
