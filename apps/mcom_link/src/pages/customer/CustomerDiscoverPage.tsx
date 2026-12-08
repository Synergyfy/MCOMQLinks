import { useEffect, useState } from 'react'
import CustomerLayout from '../../components/CustomerLayout'
import CustomerCampaignCard from '../../components/CustomerCampaignCard'
import { customerApi } from '../../api/customer'

export default function CustomerDiscoverPage() {
    const [data, setData] = useState<any>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        customerApi.discover(1, 30).then(setData).catch((err) => setError(err?.message))
    }, [])

    return (
        <CustomerLayout title="Discover campaigns">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!data && !error && <p style={{ color: '#64748b' }}>Loading campaigns…</p>}
            {data && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.9rem' }}>
                    {data.items.map((campaign: any) => (
                        <CustomerCampaignCard key={campaign.id} campaign={campaign} />
                    ))}
                </div>
            )}
        </CustomerLayout>
    )
}
