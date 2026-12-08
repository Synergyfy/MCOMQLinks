import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CustomerLayout from '../../components/CustomerLayout'
import { customerApi } from '../../api/customer'

export default function CustomerActivityPage() {
    const [data, setData] = useState<any>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        customerApi.activity(1, 50).then(setData).catch((err) => setError(err?.message))
    }, [])

    return (
        <CustomerLayout title="My activity">
            {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
            {!data && !error && <p style={{ color: '#64748b' }}>Loading activity…</p>}
            {data && !data.optedIn && (
                <div className="db-card" style={{ padding: '1rem' }}>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.85rem' }}>{data.message}</p>
                    <Link to="/account/privacy" style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: 700 }}>
                        Manage privacy settings
                    </Link>
                </div>
            )}
            {data && data.optedIn && (
                <div style={{ display: 'grid', gap: '0.5rem' }}>
                    {data.items.length === 0 && <p style={{ color: '#64748b' }}>No activity recorded yet.</p>}
                    {data.items.map((row: any) => (
                        <div key={row.id} className="db-card" style={{ padding: '0.8rem', display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                            <div>
                                <strong style={{ fontSize: '0.85rem' }}>{row.campaign?.title || row.business?.name || 'McomQLink'}</strong>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                    {row.eventType.replaceAll('_', ' ').toLowerCase()}
                                    {row.qrCode ? ` · ${row.qrCode.label}` : ''}
                                </div>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                {new Date(row.occurredAt).toLocaleString()}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </CustomerLayout>
    )
}
