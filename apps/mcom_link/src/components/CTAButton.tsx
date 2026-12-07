import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getAttribution, trackPublicEvent } from '../api/tracking'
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

        // Log one canonical CTA click. PII is captured later by the consenting
        // claim flow, never in the tracking event.
        const attribution = getAttribution()
        try {
            await trackPublicEvent({
                eventType: 'CLICK',
                sessionId: attribution?.sessionId,
                attributionToken: attribution?.token,
                rotatorItemId: offer.rotatorItemId,
                promotionalItemId: offer.promotionalItemId || offer.id,
                action:
                    offer.ctaType === 'redirect'
                        ? 'redirect'
                        : offer.ctaType,
                destinationUrl:
                    offer.leadDestination || offer.redirectUrl || undefined,
            })
        } catch (err) {
            console.error('Failed to track click:', err)
        }

        switch (offer.ctaType) {
            case 'claim': {
                navigate(`/claim/${offer.id}`, {
                    state: {
                        location: contextId,
                        email: email.trim() || undefined,
                        phone: phone.trim() || undefined,
                        rotatorItemId: offer.rotatorItemId,
                    },
                })
                break
            }
            case 'redeem':
                navigate(`/redeem/${offer.id}`, {
                    state: { location: contextId, rotatorItemId: offer.rotatorItemId },
                })
                break
            case 'redirect':
                window.open(
                    offer.leadDestination || offer.redirectUrl || '/',
                    '_blank',
                    'noopener,noreferrer',
                )
                break
            case 'call': {
                const phone = (offer.leadDestination || '').replace(
                    /[^\d+]/g,
                    '',
                )
                if (phone) window.location.href = `tel:${phone}`
                break
            }
            case 'contact': {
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
