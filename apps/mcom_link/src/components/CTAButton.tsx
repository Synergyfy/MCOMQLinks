import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { trackStorefrontEvent } from '../api/storefront'
import type { Offer } from '../types'

interface CTAButtonProps {
    offer: Offer
    locationId: string
}

export default function CTAButton({ offer, locationId }: CTAButtonProps) {
    const navigate = useNavigate()
    const [email, setEmail] = useState('')
    const [phone, setPhone] = useState('')
    const [error, setError] = useState('')

    // Lead capture is only genuinely needed for claim workflows. Browsing,
    // redeeming a code and redirecting must not require personal details.
    const requiresLead = offer.ctaType === 'claim'
    const contextId = offer.highStreetId || locationId

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (requiresLead && (!email.trim() || !phone.trim())) {
            setError('Please enter your email and phone to claim this offer.')
            return
        }

        setError('')

        // Capture the lead only when the customer supplied contact details.
        if (email.trim() || phone.trim()) {
            try {
                await trackStorefrontEvent(contextId, offer.id, 'quick_claim', {
                    email: email.trim() || undefined,
                    phone: phone.trim() || undefined,
                })
            } catch (err) {
                console.error('Failed to capture lead:', err)
            }
        }

        // Log the CTA click for analytics.
        try {
            await trackStorefrontEvent(contextId, offer.id, 'click')
        } catch (err) {
            console.error('Failed to track click:', err)
        }

        switch (offer.ctaType) {
            case 'claim': {
                const params = new URLSearchParams({ location: contextId })
                if (email.trim()) params.set('email', email.trim())
                if (phone.trim()) params.set('phone', phone.trim())
                navigate(`/claim/${offer.id}?${params.toString()}`)
                break
            }
            case 'redeem':
                navigate(`/redeem/${offer.id}?location=${contextId}`)
                break
            case 'redirect':
                try {
                    await trackStorefrontEvent(contextId, offer.id, 'redirect')
                } catch (err) {
                    console.error('Failed to track redirect:', err)
                }
                window.open(
                    offer.leadDestination || offer.redirectUrl || '/',
                    '_blank',
                    'noopener,noreferrer',
                )
                break
            case 'call': {
                try {
                    await trackStorefrontEvent(contextId, offer.id, 'call_click')
                } catch (err) {
                    console.error('Failed to track call:', err)
                }
                const phone = (offer.leadDestination || '').replace(
                    /[^\d+]/g,
                    '',
                )
                if (phone) window.location.href = `tel:${phone}`
                break
            }
            case 'contact': {
                try {
                    await trackStorefrontEvent(contextId, offer.id, 'click')
                } catch (err) {
                    console.error('Failed to track contact:', err)
                }
                const destination = offer.leadDestination || ''
                if (destination.includes('@')) {
                    window.location.href = `mailto:${destination}`
                } else if (destination) {
                    window.location.href = destination
                }
                break
            }
        }
    }

    return (
        <form className="sf-cta-wrap" onSubmit={handleSubmit}>
            {requiresLead && (
                <div className="sf-quick-inputs">
                    <input
                        type="email"
                        placeholder="Email address *"
                        className={`sf-cta-input ${error && !email ? 'sf-input-error' : ''}`}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                    <input
                        type="tel"
                        placeholder="Phone number *"
                        className={`sf-cta-input ${error && !phone ? 'sf-input-error' : ''}`}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        required
                    />
                </div>
            )}

            {error && (
                <p
                    style={{
                        fontSize: '0.7rem',
                        color: '#ef4444',
                        textAlign: 'center',
                        fontWeight: 700,
                        margin: '-0.25rem 0 0.25rem',
                    }}
                >
                    {error}
                </p>
            )}

            <button type="submit" className="sf-cta-button" id={`cta-${offer.id}`}>
                <span className="sf-cta-label">{offer.ctaLabel}</span>
                <span className="sf-cta-arrow">→</span>
            </button>
        </form>
    )
}
