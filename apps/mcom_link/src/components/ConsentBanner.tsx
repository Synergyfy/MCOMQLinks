import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { customerApi, isCustomer } from '../api/customer'
import { getConsentChoice, setConsentChoice } from '../api/tracking'

export default function ConsentBanner() {
    const [visible, setVisible] = useState(false)

    useEffect(() => {
        setVisible(getConsentChoice() === 'unknown')
    }, [])

    const choose = async (value: 'granted' | 'denied') => {
        setConsentChoice(value)
        setVisible(false)
        if (isCustomer()) {
            await customerApi.updateConsent('analytics', value).catch(() => undefined)
        }
    }

    if (!visible) return null

    return (
        <div
            role="dialog"
            aria-label="Privacy choices"
            style={{
                position: 'fixed',
                left: '1rem',
                right: '1rem',
                bottom: '1rem',
                zIndex: 1000,
                maxWidth: '760px',
                margin: '0 auto',
                background: '#0f172a',
                color: '#f8fafc',
                borderRadius: '1rem',
                padding: '1rem 1.25rem',
                boxShadow: '0 20px 40px rgba(15,23,42,0.35)',
                display: 'flex',
                gap: '1rem',
                alignItems: 'center',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
            }}
        >
            <div style={{ flex: '1 1 320px', fontSize: '0.82rem', lineHeight: 1.5 }}>
                We use privacy-safe analytics to understand which offers are useful.
                You can browse without accepting, and change this any time in{' '}
                <Link
                    to="/privacy"
                    style={{ color: '#93c5fd', textDecoration: 'underline' }}
                >
                    Privacy
                </Link>
                .
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                    onClick={() => choose('denied')}
                    style={{
                        padding: '0.55rem 0.9rem',
                        borderRadius: '0.6rem',
                        border: '1px solid #475569',
                        background: 'transparent',
                        color: '#e2e8f0',
                        fontWeight: 700,
                        cursor: 'pointer',
                    }}
                >
                    Essential only
                </button>
                <button
                    onClick={() => choose('granted')}
                    style={{
                        padding: '0.55rem 0.9rem',
                        borderRadius: '0.6rem',
                        border: 'none',
                        background: '#2563eb',
                        color: 'white',
                        fontWeight: 800,
                        cursor: 'pointer',
                    }}
                >
                    Accept analytics
                </button>
            </div>
        </div>
    )
}
