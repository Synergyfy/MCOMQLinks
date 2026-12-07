import { useEffect, useState } from 'react'
import CustomerLayout from '../../components/CustomerLayout'
import CustomerOfferCard from '../../components/CustomerOfferCard'
import { customerApi } from '../../api/customer'

export default function CustomerSavedOffersPage() {
    const [data, setData] = useState<any>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        customerApi.savedOffers(1, 50).then(setData).catch((err) => setError(err?.message))
    }, [])

    return (
        <CustomerLayout title="Saved offers">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!data && !error && <p style={{ color: '#64748b' }}>Loading saved offers…</p>}
            {data && data.items.length === 0 && (
                <p style={{ color: '#64748b' }}>You have not saved any offers yet.</p>
            )}
            {data && data.items.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.9rem' }}>
                    {data.items.map((offer: any) => (
                        <CustomerOfferCard key={offer.id} offer={offer} />
                    ))}
                </div>
            )}
        </CustomerLayout>
    )
}
