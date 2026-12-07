import { Link } from 'react-router-dom'
import SaveOfferButton from './SaveOfferButton'

export interface CustomerOffer {
    id: string
    promotionalItemId?: string
    businessId?: string | null
    businessName?: string
    headline?: string
    title?: string
    description?: string
    imageUrl?: string | null
    status?: string
    endDate?: string | null
    coupon?: {
        id: string
        code: string
        terms?: string | null
        perCustomerLimit?: number
    } | null
    isSaved?: boolean
    savedAt?: string
}

export default function CustomerOfferCard({ offer }: { offer: CustomerOffer }) {
    const itemId = offer.promotionalItemId || offer.id
    const title = offer.headline || offer.title || 'Offer'
    return (
        <article className="db-card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {offer.imageUrl && (
                <img
                    src={offer.imageUrl}
                    alt={title}
                    style={{ width: '100%', height: '150px', objectFit: 'cover' }}
                />
            )}
            <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {offer.businessName || 'MCOMLinks'}
                </div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, color: '#0f172a' }}>{title}</h3>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b', lineHeight: 1.45, flex: 1 }}>
                    {offer.description || ''}
                </p>
                {offer.coupon && (
                    <div style={{ fontSize: '0.75rem', background: '#eff6ff', color: '#1d4ed8', padding: '0.45rem 0.6rem', borderRadius: '0.5rem', fontWeight: 800 }}>
                        Coupon {offer.coupon.code}
                    </div>
                )}
                {offer.status === 'expired' && (
                    <div style={{ fontSize: '0.72rem', color: '#b91c1c', fontWeight: 700 }}>Expired</div>
                )}
                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                    <Link
                        to={`/offer/${itemId}`}
                        className="db-btn db-btn-primary"
                        style={{ textDecoration: 'none', fontSize: '0.75rem' }}
                    >
                        View offer
                    </Link>
                    <SaveOfferButton
                        promotionalItemId={itemId}
                        initialSaved={offer.isSaved}
                    />
                </div>
            </div>
        </article>
    )
}
