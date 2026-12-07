import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { customerApi, isCustomer } from '../api/customer'
import { getAttribution, trackPublicEvent } from '../api/tracking'

export default function SaveOfferButton({
    promotionalItemId,
    initialSaved,
}: {
    promotionalItemId: string
    initialSaved?: boolean
}) {
    const location = useLocation()
    const customer = isCustomer()
    const [saved, setSaved] = useState(Boolean(initialSaved))
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        if (!customer) return
        customerApi
            .offerState(promotionalItemId)
            .then((state) => setSaved(Boolean(state?.saved)))
            .catch(() => undefined)
    }, [customer, promotionalItemId])

    if (!customer) {
        return (
            <Link
                to={`/customer/login?next=${encodeURIComponent(location.pathname)}`}
                style={buttonStyle}
            >
                ☆ Save this offer
            </Link>
        )
    }

    const toggle = async () => {
        if (busy) return
        setBusy(true)
        const next = !saved
        setSaved(next)
        try {
            if (next) {
                await customerApi.saveOffer(promotionalItemId)
                const attribution = getAttribution()
                await trackPublicEvent({
                    eventType: 'SAVE',
                    sessionId: attribution?.sessionId,
                    attributionToken: attribution?.token,
                    promotionalItemId,
                }).catch(() => undefined)
            } else {
                await customerApi.unsaveOffer(promotionalItemId)
            }
        } catch {
            setSaved(!next)
        } finally {
            setBusy(false)
        }
    }

    return (
        <button onClick={toggle} disabled={busy} style={buttonStyle}>
            {saved ? '★ Saved' : '☆ Save this offer'}
        </button>
    )
}

const buttonStyle: React.CSSProperties = {
    padding: '0.65rem 1rem',
    borderRadius: '0.75rem',
    border: '1px solid #cbd5e1',
    background: '#fff',
    color: '#0f172a',
    fontWeight: 800,
    fontSize: '0.8rem',
    cursor: 'pointer',
    textDecoration: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
}
